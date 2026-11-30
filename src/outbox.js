const table = "orders";
// Releases before the bin only read the string user key and may finish an old
// create request in another tab. A bin intent must survive that request's delete.
const binKey = user => ["trash", user];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ddm-pedidos-por-enviar", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(table, { keyPath: ["user", "token"] });
      store.createIndex("user", "user");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(mode, work) {
  let database;
  try {
    database = await openDatabase();
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(table, mode, { durability: "strict" });
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      work(transaction.objectStore(table), value => { result = value; });
    });
  } catch (error) {
    const message = error?.name === "QuotaExceededError"
      ? "O aparelho está sem espaço para guardar esta encomenda."
      : "Não foi possível aceder aos pedidos guardados neste aparelho.";
    throw new Error(message, { cause: error });
  } finally {
    database?.close();
  }
}

export function putPending(user, path, payload) {
  const token = payload?.payload?.client_token;
  if (!user || !token || !["rpc/create_order", "rpc/create_counter_sheet"].includes(path)) {
    throw new Error("Faltam dados para guardar o pedido neste aparelho.");
  }
  const entry = { user, token, path, payload: { payload: payload.payload }, attempted:false, createdAt: Date.now() };
  return transact("readwrite", (store, done) => {
    const tombstone = store.getKey([binKey(user), token]);
    tombstone.onsuccess = () => {
      if (tombstone.result) return;
      const read = store.get([user, token]);
      read.onsuccess = () => {
        if (!read.result) store.add(entry);
        done(read.result || entry);
      };
    };
  }).then(value => {
    if (!value) throw Error("Esta encomenda já foi retirada.");
    return value;
  });
}

export async function listPending(user, includeRemovals = false) {
  if (!user) return [];
  return transact("readonly", (store, done) => {
    const removed = includeRemovals && store.index("user").getAll(binKey(user));
    const read = store.index("user").getAll(user);
    read.onsuccess = () => done([
      ...(removed ? removed.result.map(entry => ({...entry, user})) : []),
      ...read.result.sort((a, b) => a.createdAt - b.createdAt)
    ]);
  });
}

export function beginPendingCreate(user, token) {
  return transact("readwrite", (store, done) => {
    const read = store.get([user, token]);
    read.onsuccess = () => {
      if (read.result && !read.result.attempted) store.put({...read.result, attempted:true});
      done(Boolean(read.result));
    };
  });
}

export function discardPending(user, token, orderId, fallback) {
  return transact("readwrite", (store, done) => {
    const previous = store.getKey([binKey(user), token]);
    const read = store.get([user, token]);
    read.onsuccess = () => {
      store.delete([user, token]);
      if (!previous.result) {
        const marker = {user:binKey(user), token, trash:true, createdAt:Date.now()};
        if (orderId) marker.orderId = orderId;
        // Earlier app versions did not track send attempts. Keep the exact original
        // RPC for the server to resolve an ambiguous or already acknowledged token.
        const original = read.result || fallback;
        if (!orderId && original && read.result?.attempted !== false) {
          marker.original = {path:original.path, payload:original.payload};
        }
        store.add(marker);
      }
      done(read.result);
    };
  });
}

export function removePending(user, token, trash = false) {
  const key = [trash ? binKey(user) : user, token];
  return transact("readwrite", (store, done) => {
    const read = store.getKey(key);
    read.onsuccess = () => {
      store.delete(key);
      done(Boolean(read.result));
    };
  });
}

export function markPendingError(user, token, error, trash = false) {
  const key = [trash ? binKey(user) : user, token];
  return transact("readwrite", store => {
    const read = store.get(key);
    read.onsuccess = () => {
      if (read.result) store.put({ ...read.result, error: String(error?.message || error) });
    };
  });
}
