import {listPending, markPendingError, putPending, removePending} from "./outbox.js";

// Only the two idempotent creation RPCs enter this queue. Preparation actions stay online.
export function orderDelivery({userId, connected, send, onList, forgetDraft, onDelivered, onError}) {
  const revisionKey = "ddm-pedidos-alterados";
  let entries = [], readVersion = 0, draining = false, nextAttempt = 0;

  async function refresh() {
    const user = userId(), version = ++readVersion;
    const list = await listPending(user);
    if (version === readVersion && user === userId()) {
      entries = list;
      onList(list);
    }
  }
  async function changed() {
    try { localStorage.setItem(revisionKey, crypto.randomUUID()); } catch {}
    await refresh();
  }
  window.addEventListener("storage", event => {
    if (event.key === revisionKey) refresh().catch(onError);
  });
  function exclusive(user, work) {
    return navigator.locks ? navigator.locks.request("ddm-envio-" + user, work) : work();
  }
  async function deliver(entry, foreground) {
    if (entry.user !== userId() || !connected()) return {queued:true};
    let result;
    try {
      result = await send(entry);
    } catch (error) {
      const status = error.status;
      if (!status || status === 401 || status === 408 || status === 429 || status >= 500) {
        nextAttempt = Date.now() + 5000;
        return {queued:true, pause:!status || [401,408,429,502,503,504].includes(status)};
      }
      // A definitive rejection while the original form is open can be corrected there.
      if (foreground && entry.user === userId()) {
        await removePending(entry.user, entry.token);
        throw error;
      }
      await markPendingError(entry.user, entry.token, error);
      return {queued:true};
    }
    if (!result?.id) return {queued:true};
    forgetDraft(entry);
    await removePending(entry.user, entry.token);
    return {id:result.id};
  }
  return {
    async reset() {
      entries = [];
      nextAttempt = 0;
      ++readVersion;
      onList(entries);
      try {
        await refresh();
        for (const entry of entries) forgetDraft(entry);
      } catch (error) { onError(error); }
    },
    async submit(path, payload) {
      const user = userId();
      if (!user) throw Error("Inicia sessão.");
      const entry = await putPending(user, path, payload);
      try {
        // Another tab may already be sending a backlog. A new order can stay on
        // this device immediately, even while that network request is in flight.
        const result = navigator.locks
          ? await navigator.locks.request("ddm-envio-" + user, {ifAvailable:true},
              lock => lock ? deliver(entry, true) : {queued:true})
          : await deliver(entry, true);
        if (result.queued) forgetDraft(entry);
        return result;
      } finally { await changed().catch(onError); }
    },
    async resume(token) {
      const user = userId();
      if (!user || !connected() || draining || !entries.some(e => token ? e.token === token : !e.error)) return;
      if (!token && Date.now() < nextAttempt) return;
      draining = true;
      let delivered = false;
      try {
        await exclusive(user, async () => {
          for (const entry of await listPending(user)) {
            if (user !== userId() || !connected()) break;
            if (token ? entry.token !== token : entry.error) continue;
            const result = await deliver(entry, false);
            if (result.id) delivered = true;
            if (result.pause) break;
          }
          await changed();
        });
      } catch (error) { onError(error); }
      finally { draining = false; }
      if (delivered && user === userId()) onDelivered();
    }
  };
}
