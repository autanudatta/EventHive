const POSTGRES_INT_MAX = 2_147_483_647;

export const isValidId = (id: unknown): id is number =>
  typeof id === "number" &&
  Number.isSafeInteger(id) &&
  id > 0 &&
  id <= POSTGRES_INT_MAX;