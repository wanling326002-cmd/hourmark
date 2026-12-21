// /api/... on Wix hosting: the shared handler (src/lib/api-route.js) with Wix's own elevated access.
import type { APIRoute } from "astro";
import { auth, httpClient } from "@wix/essentials";
import { makeHandler } from "../../lib/api-route.js";

export const prerender = false;

const handler: APIRoute = makeHandler(() => auth.elevate(httpClient.fetchWithAuth) as unknown as typeof fetch);

export const GET = handler;
export const POST = handler;
export const DELETE = handler;
