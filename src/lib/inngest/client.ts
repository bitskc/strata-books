import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "strata",
  signingKey: process.env.INNGEST_SIGNING_KEY,
});
