import {RealtimeClient} from '@supabase/realtime-js';

// Only a revision travels on the channel. The signed-in app always reads the
// current queue through the normal API, including its access and trash rules.
export function queueFeed(base, publicKey, refresh) {
  let token = null, current = null, retry, failures = 0;

  function close() {
    clearTimeout(retry);
    const old = current;
    current = null;
    if (!old) return;
    clearTimeout(old.timeout);
    void old.channel?.unsubscribe(1000).catch(()=>{});
    void old.client?.disconnect().catch(()=>{});
  }

  async function connect() {
    const connection = {ready:false};
    current = connection;
    function lost() {
      if (current !== connection) return;
      close();
      if (connection.ready) refresh();
      retry = setTimeout(connect, Math.min(30000, 2000 * 2 ** failures++));
    }
    function ready() {
      if (current !== connection || connection.ready) return;
      connection.ready = true;
      failures = 0;
      clearTimeout(connection.timeout);
      refresh(); // Cover changes during the initial read or a reconnect.
    }
    try {
      connection.timeout = setTimeout(lost, 12000);
      const client = connection.client = new RealtimeClient(base.replace(/^http/, 'ws')+'/realtime/v1', {
        params:{apikey:publicKey}, vsn:'1.0.0', heartbeatIntervalMs:10000,
        heartbeatCallback:status => { if (status === 'timeout' || status === 'error') lost(); }
      });
      await client.setAuth(token);
      if (current !== connection) return;
      const channel = connection.channel = client.channel('ddm-queue');
      channel.on('postgres_changes', {event:'UPDATE', schema:'public', table:'ddm_queue_signal'}, () => {
        if (current !== connection) return;
        if (connection.ready) refresh();
        else ready();
      }).on('system', {}, message => {
        // A joined socket alone does not mean the database subscription works.
        if (message.status === 'error') lost();
        else if (message.extension === 'postgres_changes' && message.status === 'ok') ready();
      }).subscribe(status => {
        if (status !== 'SUBSCRIBED') lost();
      });
    } catch { lost(); }
  }

  return {
    active: () => Boolean(current?.ready && current.client.isConnected()),
    use(next) {
      if (next === token) return;
      close();
      token = next;
      failures = 0;
      if (token) void connect();
    }
  };
}
