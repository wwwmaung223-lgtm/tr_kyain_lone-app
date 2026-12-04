# Tr.Kyain Lone — Claude AI Engineering Handoff

**Prepared:** 2026-12-04  
**Repository:** https://github.com/wwwmaung223-lgtm/tr_kyain_lone-app  
**Handoff branch:** `feature/dedicated-worksheet-ai`  
**Source commit audited:** `e8bde1c8f9338e7d48760a7cc57bfccd4f978e93`  
**Parent commit:** `e3550e01658ca17d4875b4e4415d40754aeeced3`

> This handoff describes the tracked source tree and Cloudflare project configuration inspected on 2026-12-04. It is not a claim that every live integration has been end-to-end tested. Do not deploy to production or change database policies/secrets without an explicit owner-approved plan.

## 1. Product summary

Tr.Kyain Lone is a responsive bilingual (Myanmar + English) teacher/student learning and assessment web app. The README describes teacher email/password authentication, AI photo/PDF-to-quiz creation, manual question editing, answer sheets, student quiz codes/links, timed quizzes, submissions, teacher grading/leaderboards/gradebook, a Teaching Hub, and KPay-based subscription requests with manual administrator review.

The frontend is a React 18 + Vite single-page application. It includes a Progressive Web App manifest, service worker, custom SVG icons, and responsive styles intended for mobile and desktop.

## 2. Repository and current source state

- GitHub repository: `wwwmaung223-lgtm/tr_kyain_lone-app`
- Default / production branch configured in Cloudflare: `main`
- Feature branch: `feature/dedicated-worksheet-ai`
- Audited feature commit: `e8bde1c8f9338e7d48760a7cc57bfccd4f978e93`
- This commit changes only `functions/api/worksheet-assistant.js`: the Gemini model-name prefix removal was changed to a `startsWith('models/') ? slice(7) : name` expression to fix a Wrangler/ESBuild parser failure.
- Parent commit `e3550e0...` failed while bundling Pages Functions at line 93 of that file. Vite frontend build had succeeded; Wrangler failed on the regex literal.
- The new feature commit completed Cloudflare Preview build and deploy successfully (verified from Cloudflare API).
- Preview deployment URL: https://4445b628.tr-kyain-lone.pages.dev
- Stable branch alias reported by Cloudflare: https://feature-dedicated-worksheet.tr-kyain-lone.pages.dev
- Production branch is `main`; the feature branch deployment is Preview only. Do not assume the feature commit is in Production.

## 3. Cloudflare Pages configuration (verified live)

- Project name: `tr-kyain-lone`
- Project subdomain: `tr-kyain-lone.pages.dev`
- Pages project ID: `3c25c63e-e047-4b5e-b24c-b4985c25e4ba`
- Connected GitHub repository: `wwwmaung223-lgtm/tr_kyain_lone-app`
- Production branch: `main`
- Preview deployment setting: all branches
- Root directory: `/`
- Build command: `npm run build`
- Output directory: `dist`
- Wrangler config: `wrangler.toml`
- Pages Functions enabled.
- Workers AI binding exists with binding name `AI`.
- Compatibility date: `2026-11-23`.
- Latest inspected feature Preview commit: `e8bde1c8f9338e7d48760a7cc57bfccd4f978e93`, build and deploy stages both succeeded.
- Production deployment observed: commit `d6cba3a196fc7b6d3c6ea43ad22cc714a5938807` on `main`, URL https://d2b34540.tr-kyain-lone.pages.dev (status success at inspection time).
- Preview environment reported no environment variables. Production environment listed a secret named `GEMINI_APT_KEY`, but its value was empty in the API response. Do not copy, print, or expose secrets. Verify and configure the correct secret in Cloudflare before relying on Gemini fallback.

## 4. Integrations and service boundaries

### Supabase
- Used for teacher authentication, database persistence, Row Level Security, and private KPay receipt storage.
- README environment names: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, plus server-side `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
- The worksheet endpoint also contains fallback Supabase project URL and publishable key values in source. Treat the publishable key as public client configuration, not as a service-role secret.
- SQL migrations live under `supabase/migrations/`; apply in timestamp order to the intended Supabase project only after reviewing existing schema state.
- Private Storage bucket: `kpay-receipts`. Migration sets it private and limits uploads to JPEG/PNG/WebP up to 5 MB. Policies restrict users to their own receipt folder and allow admin review.
- Auth is expected to use email/password. README asks to configure production/local Auth URLs and enable leaked-password protection.

### Cloudflare Pages / Pages Functions / Workers AI
- Hosts the Pages frontend and server-side endpoints under `functions/api/`.
- Wrangler config declares Workers AI binding `AI`.
- Endpoints include quiz generation, Supabase proxy, and the newly added worksheet assistant.
- The worksheet assistant checks Supabase user identity server-side before processing.
- Image MIME allowlist: JPEG, PNG, WebP, PDF; payload cap is approximately 3 MB encoded.
- For images, Workers AI is attempted when binding exists; Gemini is a fallback when `GEMINI_API_KEY` or `GEMINI_APT_KEY` exists. PDF skips Workers AI and uses Gemini.
- The model list is retrieved from Gemini API and Flash models supporting `generateContent` are selected.
- Do not assume AI provider credentials are configured in Preview: Cloudflare reported no Preview env vars.

### Gemini API
- Used server-side for multimodal worksheet/quiz processing.
- Required server-side variable: `GEMINI_API_KEY` (the code also accepts legacy `GEMINI_APT_KEY`).
- Never put this key in a `VITE_*` variable, browser bundle, repository, or client-side config.

### Vercel
- `vercel.json` configures Vite build and SPA fallback routing.
- `api/generate-quiz.js` is a Vercel same-origin bridge that forwards requests to `https://tr-kyain-lone.pages.dev/api/generate-quiz`.
- This bridge has a 5 MB request body limit and a 285-second upstream timeout.
- The live Cloudflare Pages project is also Git-connected. Confirm which platform is intended to be canonical before changing deployment workflows; avoid accidentally creating two conflicting production paths.

### PWA / browser capabilities
- `manifest.webmanifest`, `sw.js`, `icons/icon.svg`, and `icons/maskable.svg` support installable PWA behavior.
- `index.html` loads DM Sans and Noto Sans Myanmar from Google Fonts.
- QR code support is provided by `qrcode.react`.

### KPay
- KPay is a manual subscription-payment proof/review flow, not an automated payment gateway or card processor.
- Users upload a receipt to the private Supabase Storage bucket. An administrator manually approves/rejects it; a database RPC updates subscription state.
- Do not describe this as automated KPay settlement.

## 5. UI design system and design source files

The checked-in design implementation is source-code based:
- `App.jsx` — primary application shell, navigation, auth and most major screens/state.
- `AdminPanel.jsx` — administrator interface.
- `AiQuizStudio.jsx` — AI quiz/worksheet authoring experience.
- `SubscriptionCenter.jsx` — subscription plans/payment-request interface.
- `TeachingHub.jsx` — teacher classes, lessons, question bank and homework workspace.
- `styles.css` — global styles and visual system.
- `icons/icon.svg`, `icons/maskable.svg` — brand/app icons.
- `manifest.webmanifest` — PWA identity, theme and icon metadata.
- `index.html` — font loading, metadata, app title and PWA wiring.

The CSS includes a light indigo/violet/cyan liquid-glass visual language: translucent glass panels, blurred backgrounds, gradient CTA, soft animated morph shapes, rounded surfaces, responsive mobile adjustments, and reduced-motion/reduced-transparency accommodations. The font stack includes DM Sans and Noto Sans Myanmar. Preserve existing screen flows and responsive behavior unless the owner explicitly approves a redesign.

**Figma caveat:** README mentions a Figma design source, but the inspected Git tree contains no `.fig` file, Figma export, or dedicated design-token package. The actual editable UI implementation present in this repository is JSX/CSS/SVG. Claude should not claim it has the original Figma source. If the Figma file exists in a separate workspace, request its share link/access from the owner.

## 6. Tracked file inventory (36 files)

- `.env.example`
- `AdminPanel.jsx`
- `AiQuizStudio.jsx`
- `App.jsx`
- `README.md`
- `SubscriptionCenter.jsx`
- `TeachingHub.jsx`
- `api/generate-quiz.js`
- `functions/api/generate-quiz.js`
- `functions/api/supabase-proxy.js`
- `functions/api/worksheet-assistant.js`
- `google201c21ac1ff996cf.html`
- `icons/icon.svg`
- `icons/maskable.svg`
- `index.html`
- `main.jsx`
- `manifest.webmanifest`
- `package.json`
- `postcss.config.js`
- `public/google201c21ac1ff996cf.html`
- `styles.css`
- `supabase/migrations/20261121000000_quiz_assessment_backend.sql`
- `supabase/migrations/20261122000000_teaching_platform_foundation.sql`
- `supabase/migrations/20261122010000_kpay_review_workflow.sql`
- `supabase/migrations/20261122020000_admin_allowlist_hardening.sql`
- `supabase/migrations/20261122030000_subscription_access_enforcement.sql`
- `supabase/migrations/20261122053000_auto_trial_and_student_submission_access.sql`
- `supabase/migrations/20261122074501_gate_class_students_subscription.sql`
- `supabase/migrations/20261122074634_add_teaching_platform_foreign_key_indexes.sql`
- `supabase/migrations/20261122074840_gate_homework_submissions_subscription.sql`
- `supabase/migrations/20261122082701_grant_kpay_admin_rpcs.sql`
- `sw.js`
- `tailwind.config.js`
- `vercel.json`
- `vite.config.js`
- `wrangler.toml`

There are 36 tracked blobs in the audited Git tree. GitHub's source archive includes these tracked files and preserves their directory structure. Generated build output such as `dist/`, `node_modules/`, runtime secrets, Cloudflare account data, and Supabase live data are not part of the source archive.

## 7. Database and security model (from checked-in migrations / README)

Migration filenames indicate the database rollout sequence:
1. Quiz assessment backend.
2. Teaching platform foundation.
3. KPay receipt review workflow.
4. Admin allowlist hardening.
5. Subscription access enforcement.
6. Automatic trial and student submission access.
7. Gate class-student access by subscription.
8. Add foreign-key indexes for teaching-platform tables.
9. Gate homework-submission access by subscription.
10. Grant the KPay admin review RPC.

The README describes RLS-protected teacher-owned records, server-side MCQ grading, private receipt storage, and subscription gates. Review every migration before applying it to a new project. Do not run migrations blindly against an existing production database. Confirm the live schema, migration history, storage policies, Auth settings, and backups first.

## 8. Current known limitations / items to verify

- AI-generated questions and OCR/transcription must be reviewed by the teacher before publishing; low-quality images, handwriting and complex layouts can be misread.
- README explicitly says Teaching Hub is currently teacher-side for class, lesson, question bank and homework records; full student homework submission and class roster workflows are not yet complete.
- KPay is manual review, not a payment gateway.
- Confirm Gemini key is present and correctly named in both Preview and Production where needed; Cloudflare's inspected Preview config had no environment variables and the Production secret appeared empty.
- Confirm Supabase Auth URL allowlist, RLS policies, Storage bucket privacy and migration history.
- Test the worksheet assistant end-to-end with a valid teacher session, JPEG/PNG/WebP and PDF, including provider failure and timeout paths.
- Test student quiz access from a separate unauthenticated browser/device; confirm answer keys are not exposed to students.
- Test mobile layouts, keyboard focus, reduced motion, slow network, empty states and offline/PWA behavior.
- Check whether Vercel is still used in production. The Vercel quiz bridge points at the Cloudflare Pages apex domain.
- There is no live database dump, user data, secret value, or Figma binary in this source handoff.

## 9. Local development

Requirements: Node.js 20+.

```bash
npm install
npm run dev
npm run build
```

Use `.env.example` as a template. Never replace real production values with placeholders or commit actual secrets. For local Pages Functions testing, use Wrangler and configure local secrets separately.

## 10. Claude AI operating instructions

1. First inspect the entire repository and this handoff document. Treat the audited commit above as the baseline.
2. Do not redesign the UI, change navigation, remove features, or alter responsive behavior without an explicit request.
3. Keep quiz generation and worksheet assistant endpoints isolated; worksheet-specific changes must not regress `/api/generate-quiz`.
4. Do not expose Gemini keys, Supabase service-role keys, private receipt URLs, auth tokens, or user data.
5. Do not change database migrations, RLS, admin allowlist, subscription logic, or payment review RPC without explaining the impact and requesting approval.
6. Run `npm run build` after code changes. For Pages Functions, also verify Wrangler can bundle the Functions; a successful Vite build alone is insufficient.
7. Deploy to Preview first. Verify the exact commit, deployment status, preview URL and runtime behavior before considering production.
8. Never say Production is updated unless a deployment on `main` is verified as successful.
9. Report changed files, commit SHA, build logs/errors, tests performed, remaining risks, and exact preview URL.
10. Ask the owner before changing hosting architecture, domain/DNS, paid services, API provider, payment flow, or account-level settings.

## 11. Reference links

- Repository: https://github.com/wwwmaung223-lgtm/tr_kyain_lone-app
- Feature branch: https://github.com/wwwmaung223-lgtm/tr_kyain_lone-app/tree/feature/dedicated-worksheet-ai
- Audited commit: https://github.com/wwwmaung223-lgtm/tr_kyain_lone-app/commit/e8bde1c8f9338e7d48760a7cc57bfccd4f978e93
- Cloudflare Preview: https://4445b628.tr-kyain-lone.pages.dev
- Stable feature alias: https://feature-dedicated-worksheet.tr-kyain-lone.pages.dev
- Production branch: `main` (do not confuse with Preview).


## 12. File-by-file purpose map

| File | Purpose |
|---|---|
| `.env.example` | Placeholder environment-variable template; contains no production secret values. |
| `App.jsx` | Main React application, primary shell and most application screens/state. |
| `AdminPanel.jsx` | Admin review/management UI. |
| `AiQuizStudio.jsx` | AI-assisted quiz creation and worksheet authoring UI. |
| `SubscriptionCenter.jsx` | Subscription plan and KPay payment-request UI. |
| `TeachingHub.jsx` | Teacher workspace for classes, lessons, question bank and homework records. |
| `main.jsx` | React entry point, CSS import, service-worker registration and root render. |
| `styles.css` | Tailwind directives, global typography, liquid-glass visual system, responsive and accessibility rules. |
| `index.html` | HTML shell, Myanmar language metadata, Google Fonts, PWA manifest and app title. |
| `package.json` | Dependencies and npm scripts. |
| `vite.config.js` | React/Vite build setup and vendor chunk splitting. |
| `tailwind.config.js` | Tailwind content/theme configuration. |
| `postcss.config.js` | PostCSS/Tailwind processing configuration. |
| `wrangler.toml` | Cloudflare Pages project name, build output and Workers AI binding. |
| `vercel.json` | Vercel Vite build/output and SPA fallback rewrite. |
| `api/generate-quiz.js` | Vercel same-origin proxy/bridge to the Cloudflare quiz endpoint. |
| `functions/api/generate-quiz.js` | Cloudflare server-side quiz generation endpoint. |
| `functions/api/worksheet-assistant.js` | Dedicated worksheet OCR/transformation AI endpoint; authenticates teacher and uses Workers AI/Gemini provider flow. |
| `functions/api/supabase-proxy.js` | Cloudflare server-side Supabase proxy endpoint. |
| `README.md` | Project overview, setup, environment variables, Supabase setup, deployment checklist and known limitations. |
| `CLAUDE_HANDOFF.md` | This engineering handoff and integration inventory for Claude AI. |
| `manifest.webmanifest` | Installable PWA metadata, display mode, theme, language and app icons. |
| `sw.js` | Browser service worker for PWA/offline caching behavior. |
| `icons/icon.svg` | Primary app icon. |
| `icons/maskable.svg` | Maskable PWA icon. |
| `google201c21ac1ff996cf.html` | Google site ownership verification file at repository root. |
| `public/google201c21ac1ff996cf.html` | Public-folder copy of Google site ownership verification file. |
| `supabase/migrations/20261121000000_quiz_assessment_backend.sql` | Initial quiz/assessment database objects and policies. |
| `supabase/migrations/20261122000000_teaching_platform_foundation.sql` | Teacher workspace foundation: classes, students, lesson plans, question bank, homework and trial initialization. |
| `supabase/migrations/20261122010000_kpay_review_workflow.sql` | Private KPay receipt bucket/policies and payment-review RPC. |
| `supabase/migrations/20261122020000_admin_allowlist_hardening.sql` | Database-backed platform-admin allowlist and hardened admin policies/RPC. |
| `supabase/migrations/20261122030000_subscription_access_enforcement.sql` | Subscription access function and restrictive quiz/submission access policies. |
| `supabase/migrations/20261122053000_auto_trial_and_student_submission_access.sql` | Automatic trial/student submission access updates. |
| `supabase/migrations/20261122074501_gate_class_students_subscription.sql` | Subscription gate for class roster access. |
| `supabase/migrations/20261122074634_add_teaching_platform_foreign_key_indexes.sql` | Foreign-key indexes for teaching-platform records. |
| `supabase/migrations/20261122074840_gate_homework_submissions_subscription.sql` | Subscription gate for homework-submission access. |
| `supabase/migrations/20261122082701_grant_kpay_admin_rpcs.sql` | Grants authenticated access to the intended admin KPay review RPC. |

