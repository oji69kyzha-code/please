import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { handleSaveLeads } from "./routes/save-leads";
import {
  handleGetUserLists,
  handleSaveUserLists,
  handleUpsertList,
  handleDeleteList,
} from "./routes/user-lists";
import {
  handleCreateCheckoutSession,
  handleWebhook,
} from "./routes/stripe-checkout";

export function createServer() {
  const app = express();

  // Middleware
  // Note: Stripe webhook needs raw body, so we need to handle it separately
  app.use(
    express.json({
      verify: (req: any, res: any, buf: Buffer) => {
        // Store raw body for webhook verification
        if (req.originalUrl.includes("/api/stripe/webhook")) {
          req.rawBody = buf.toString("utf8");
        }
      },
    })
  );
  app.use(cors());
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // Save leads endpoint
  app.post("/api/leads/save", handleSaveLeads);

  // User lists endpoints
  app.get("/api/user/lists", handleGetUserLists);
  app.post("/api/user/lists", handleSaveUserLists);
  app.post("/api/user/lists/upsert", handleUpsertList);
  app.post("/api/user/lists/delete", handleDeleteList);

  // Stripe endpoints
  app.post("/api/stripe/checkout", handleCreateCheckoutSession);
  app.post("/api/stripe/webhook", handleWebhook);

  return app;
}
