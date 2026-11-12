import {
  visibilityAutorunDispatch,
  visibilityAutorunWorkspace,
} from "@/lib/inngest/functions/visibility-autorun";

/** Register Inngest functions here as they are added. */
export const functions = [
  visibilityAutorunDispatch,
  visibilityAutorunWorkspace,
];
