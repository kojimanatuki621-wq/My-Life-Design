export class TransactionManager {
  #database;
  constructor(database) {
    if (!database || typeof database.transaction !== "function") throw new TypeError("A Database instance is required.");
    this.#database = database;
  }
  run(storeNames, mode, operation) {
    if (typeof operation !== "function") throw new TypeError("Transaction operation must be a function.");
    return this.#database.transaction(storeNames, mode, (transaction) => operation(transaction));
  }
}
