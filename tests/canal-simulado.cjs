// Canal Supabase Realtime local, protocolo Phoenix JSON 1.0.0.
const assert = require('node:assert/strict');
const topic = 'realtime:ddm-queue';
const change = {event:'UPDATE', schema:'public', table:'ddm_queue_signal'};

function canalSimulado(enabled, errors) {
  const members = new Map(), blocked = new Set();
  let revision = 0;
  async function disconnect(device, value) {
    if (!value) return blocked.delete(device);
    blocked.add(device);
    const socket = members.get(device);
    members.delete(device);
    await socket?.close({code:1011});
  }
  async function install(context, device, token) {
    await context.routeWebSocket('**/*', socket => {
      const leave = () => { if (members.get(device) === socket) members.delete(device); };
      socket.onClose(leave);
      socket.onMessage(raw => {
        try {
          if (!enabled || blocked.has(device)) return socket.close({code:1011});
          const message = JSON.parse(raw);
          const {event, ref, join_ref, payload} = message;
          const reply = response => socket.send(JSON.stringify({topic:message.topic, event:'phx_reply',
            ref, join_ref, payload:{status:'ok', response}}));
          if (event === 'heartbeat') return reply({});
          if (event === 'phx_leave') { leave(); return reply({}); }
          if (event === 'access_token') return assert.equal(payload.access_token, token);
          assert.equal(event, 'phx_join');
          assert.equal(new URL(socket.url()).searchParams.get('vsn'), '1.0.0');
          assert.equal(message.topic, topic);
          assert.equal(payload.access_token, token);
          assert.deepEqual(payload.config.postgres_changes, [change]);
          members.set(device, socket);
          reply({postgres_changes:[{...change, id:1}]});
          socket.send(JSON.stringify({topic, event:'system', ref:null, join_ref, payload:{
            extension:'postgres_changes', status:'ok', channel:topic, message:'Subscribed to PostgreSQL'
          }}));
        } catch (error) { errors.push(error); }
      });
    });
  }
  function notify() {
    if (!enabled) return;
    const data = {schema:change.schema, table:change.table, type:change.event,
      record:{id:1, revision:++revision}, old_record:{id:1}, errors:null,
      columns:[{name:'id', type:'int2'},{name:'revision', type:'int8'}], commit_timestamp:new Date().toISOString()};
    const message = JSON.stringify({topic, event:'postgres_changes', ref:null, payload:{ids:[1], data}});
    for (const [device, socket] of members) {
      setTimeout(() => { if (members.get(device) === socket) socket.send(message); }, 40);
    }
  }
  return {install, disconnect, notify, members};
}

module.exports = {canalSimulado};
