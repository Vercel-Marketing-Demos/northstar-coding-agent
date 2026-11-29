import { localDev, vercelSubject } from "eve/channels/auth";
import { eveChannel, eveVercelOidc } from "eve/channels/eve";

// The default HTTP channel's auth, plus permission for evals to stub tools.
//
// Evals stub the GitHub tool so they never push branches or open pull requests
// (evals/lib/stubs.ts). Only the northstar project's development OIDC token, which
// `vercel env pull` gives the eval runner, may create stubbed sessions. Production
// and preview deployments accept the same token, so one eval run can compare them.
export default eveChannel({
  auth: [
    eveVercelOidc({
      subjects: [
        {
          subject: vercelSubject({ teamSlug: "marketing-demos-0826-vtest314", projectName: "northstar", environment: "development" }),
          allowToolStubs: true,
        },
      ],
    }),
    async (request) => {
      const caller = await localDev()(request);
      return caller ? { ...caller, allowToolStubs: true } : null;
    },
  ],
});
