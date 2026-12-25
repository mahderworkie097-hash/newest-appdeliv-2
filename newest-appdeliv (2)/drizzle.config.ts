import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";

dotenv.config();

const connectionString = process.env.DATABASE_URL;
const sqlHost = process.env.SQL_HOST || process.env.PGHOST || "localhost";
const sqlDbName = process.env.SQL_DB_NAME || process.env.PGDATABASE || "king_mass_db";
const user = process.env.SQL_ADMIN_USER || process.env.SQL_USER || process.env.PGUSER || "postgres";
const password = process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD || process.env.PGPASSWORD || "root";
const port = Number(process.env.SQL_PORT || process.env.PGPORT || 5432);

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["public"],
  dbCredentials: connectionString
    ? { url: connectionString }
    : {
        host: sqlHost,
        port: port,
        user: user,
        password: password,
        database: sqlDbName,
        ssl: false,
      },
  verbose: true,
});
