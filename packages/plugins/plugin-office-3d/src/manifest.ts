import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

export const PLUGIN_ID = "paperclip.office-3d";
export const OFFICE_DATA_KEY = "office";
export const OFFICE_ROUTE = "office";
export const OFFICE_PAGE_EXPORT = "OfficePage";

/**
 * A read-only 3D view of the company: departments as rooms, agents at desks
 * colored by status, and the board's desk with the approvals waiting for it.
 */
const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: "0.1.0",
  displayName: "3D Office",
  description: "Walk through the company as a 3D office: departments, agents by live status, active tasks, and approvals waiting for the board.",
  author: "Paperclip",
  categories: ["ui"],
  capabilities: ["ui.page.register", "agents.read", "issues.read", "approvals.read"],
  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui",
  },
  ui: {
    slots: [
      {
        type: "page",
        id: "office-3d-page",
        displayName: "3D Office",
        exportName: OFFICE_PAGE_EXPORT,
        routePath: OFFICE_ROUTE,
      },
    ],
  },
};

export default manifest;
