import { Hono } from "hono";
import { requireUser, type AppVars } from "../middleware/auth.js";
import { clipboardRoutes } from "./state/clipboard.js";
import { communityDeckRoutes } from "./state/communityDecks.js";
import { miscStateRoutes } from "./state/misc.js";
import { noteRoutes } from "./state/notes.js";
import { plannerRoutes } from "./state/planner.js";
import { srsRoutes } from "./state/srs.js";

export const stateRoutes = new Hono<AppVars>();
stateRoutes.use("*", requireUser);

stateRoutes.route("/", clipboardRoutes);
stateRoutes.route("/", plannerRoutes);
stateRoutes.route("/", communityDeckRoutes);
stateRoutes.route("/", srsRoutes);
stateRoutes.route("/", noteRoutes);
stateRoutes.route("/", miscStateRoutes);
