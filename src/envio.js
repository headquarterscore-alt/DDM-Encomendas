import {beginPendingCreate, discardPending, listPending, markPendingError, putPending, removePending} from "./outbox.js";

// Creations and removals by token are idempotent. Preparation actions stay online.
export function orderDelivery({userId, connected, send, trash, onList, forgetDraft, onDelivered, onError}) {
  const revisionKey = "ddm-pedidos-alterados";
  let entries = [], readVersion = 0, draining = false, nextAttempt = 0;

  async function refresh() {
    const user = userId(), version = ++readVersion;
    const list = await listPending(user, true);
    if (version === readVersion && user === userId()) {
      entries = list;
      onList(list.filter(entry => !entry.trash), list.filter(entry => entry.trash));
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
    if (!entry.trash && !await beginPendingCreate(entry.user, entry.token)) {
      if (foreground) throw Error("Esta encomenda já foi processada.");
      return {};
    }
    if (entry.user !== userId() || !connected()) return {queued:true};
    let result;
    try {
      result = entry.trash ? await trash(entry.orderId ? null : entry.token, entry.orderId || null, entry.original) : await send(entry);
      if (entry.trash && result?.trashed !== true) throw Error("A loja ainda não confirmou a remoção.");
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
      await markPendingError(entry.user, entry.token, error, entry.trash);
      return {queued:true};
    }
    if (entry.trash) {
      await removePending(entry.user, entry.token, true);
      return {trashed:true};
    }
    if (!result?.id) return {queued:true};
    forgetDraft(entry);
    const existed = await removePending(entry.user, entry.token);
    if (!existed && foreground) throw Error("Esta encomenda já foi processada.");
    return {id:result.id};
  }
  async function scheduleRemoval(token, orderId, fallback) {
    const user = userId();
    if (!user || !token) throw Error("Inicia sessão e escolhe uma encomenda.");
    const original = await discardPending(user, token, orderId, fallback);
    if (original) forgetDraft(original);
    await changed();
    if (user === userId()) void queue.resume(token);
    return {queued:true};
  }
  const queue = {
    async reset() {
      entries = [];
      nextAttempt = 0;
      ++readVersion;
      onList([], []);
      try {
        await refresh();
        for (const entry of entries) if (!entry.trash) forgetDraft(entry);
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
    discard(token, original) { return scheduleRemoval(token, null, original); },
    discardOrder(id) { return scheduleRemoval(id && "order:" + id, id); },
    async resume(token) {
      const user = userId();
      if (!user || !connected() || draining || !entries.some(e => token ? e.token === token : !e.error)) return;
      if (!token && Date.now() < nextAttempt) return;
      draining = true;
      let delivered = false;
      try {
        await exclusive(user, async () => {
          for (const entry of await listPending(user, true)) {
            if (user !== userId() || !connected()) break;
            if (token ? entry.token !== token : entry.error) continue;
            const result = await deliver(entry, false);
            if (result.id || result.trashed) delivered = true;
            if (result.pause) break;
          }
          await changed();
        });
      } catch (error) { onError(error); }
      finally { draining = false; }
      if (delivered && user === userId()) onDelivered();
    }
  };
  return queue;
}
