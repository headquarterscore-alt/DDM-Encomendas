const table = "orders";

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
  const entry = { user, token, path, payload: { payload: payload.payload }, createdAt: Date.now() };
  return transact("readwrite", (store, done) => {
    const read = store.get([user, token]);
    read.onsuccess = () => {
      if (read.result) {
        done(read.result);
        return;
      }
      store.add(entry);
      done(entry);
    };
  });
}

export async function listPending(user) {
  if (!user) return [];
  return transact("readonly", (store, done) => {
    const read = store.index("user").getAll(user);
    read.onsuccess = () => done(read.result.sort((a, b) => a.createdAt - b.createdAt));
  });
}

export function removePending(user, token) {
  return transact("readwrite", store => { store.delete([user, token]); });
}

export function markPendingError(user, token, error) {
  return transact("readwrite", store => {
    const read = store.get([user, token]);
    read.onsuccess = () => {
      if (read.result) store.put({ ...read.result, error: String(error?.message || error) });
    };
  });
}
