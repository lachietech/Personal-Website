import mongoose from "mongoose";
import "./environment.js";

mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

function createDatabaseConnection(label, instance = mongoose) {
  // Models can register on these handles without opening network connections.
  const connection = instance.createConnection();
  connection.on("connected", () =>
    console.log(`Connected to ${label} database.`),
  );
  connection.on("error", (error) =>
    console.error(`${label} DB error:`, error.message),
  );
  return connection;
}

export const uniformsDb = createDatabaseConnection("HFSS Uniforms");
export const clientPortalDb = createDatabaseConnection("Client Portal");
export const seniorCitzDb = createDatabaseConnection("Sandgate Seniors");
// Preserve the imported API's query behaviour on its own Mongoose instance;
// Nielsen's global filter settings continue to protect the other modules.
export const revolutionDb = createDatabaseConnection(
  "Revolution Rumble",
  new mongoose.Mongoose({ sanitizeFilter: false, strictQuery: false }),
);

const databases = [
  [clientPortalDb, "MONGO_URI_CLIENT"],
  [uniformsDb, "MONGO_URI_UNIFORMS"],
  [seniorCitzDb, "MONGO_URI_SENIOR_CITZ", true],
  [revolutionDb, "MONGO_URI_REVOLUTION", true],
];

export async function connectDatabases(env = process.env) {
  // Wait for every attempt to settle before cleanup so none can open afterward.
  const results = await Promise.allSettled(
    databases.map(async ([connection, key, optional]) => {
      if (optional && !env[key]?.trim()) return;
      if (!env[key]?.trim()) throw new Error(`Missing configuration: ${key}`);
      await connection.openUri(env[key]);
    }),
  );
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    await disconnectDatabases();
    throw failure.reason;
  }
}

export async function disconnectDatabases() {
  await Promise.all(databases.map(([connection]) => connection.close()));
}
