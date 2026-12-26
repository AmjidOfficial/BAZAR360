import dotenv from "dotenv";
import express from "express";
import { createServer as createViteServer } from "vite";
import { createApp } from "./server";

dotenv.config();

const app = await createApp();
const vite = await createViteServer({
  server: { middlewareMode: true },
  appType: "spa"
});

app.use(vite.middlewares);

const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", () => {
  console.log(`BAZAR360 development server running at http://localhost:${port}`);
});
