<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## SoyTrace: project rules

- **Access lives in the database.** Every table has RLS; lot visibility goes through `user_lote_ids()` and its siblings. Why: no screen or query may return data from a lot the user is not linked to.
- **Explicit grants only.** New tables get no automatic privileges; each migration grants exactly the commands and columns its policies allow. Why: broad default grants once let a user approve their own account.
- **Multi-step or privileged writes are database functions** (`criar_lote`, `adicionar_vinculo`, `encerrar_vinculo`, `responder_convite`, `admin_definir_status`) called with `supabase.rpc`. Why: they stay atomic and never expose other users' profiles.
- **Roles are permanent and stored in `user_roles`,** set by the signup trigger; the Admin role is never selectable at signup.
- **UI text is bilingual at the call site:** `tr("português", "english")` from `useI18n()`; enum labels in `src/lib/labels.ts`. Why: PT-BR is the default with an English option.
- **Signed-in pages live under `src/routes/_authenticated/`** (client-rendered, gate in `route.tsx`); reads use a route loader plus `useSuspenseQuery` with options from `src/lib/queries.ts`.
- **Isolation tests** in `src/test/isolamento.test.ts` run against the demo accounts when `SOYTRACE_DEMO_PASSWORD` is set; run them after any policy or grant change.
- **Admin checks use `is_admin()`** (admin role and approved account), never `has_role(..., 'admin')` alone. Why: a rejected Admin must lose access.
- **RLS audit** in `src/test/rls-auditoria.test.ts` builds a temporary second producer and lot (needs the service key) and checks every table; run it with the isolation tests after any policy change.
- **Document delivery goes through authenticated server functions and database RPCs**, with Storage SELECT denied to app users; geospatial parsing is shared by browser and server, and registration is idempotent per uploaded path. Why: audit every access and prevent client-forged geometry or duplicate versions.
- **Compliance analysis runs only on the server** (`src/lib/conformidade.server.ts`, called from server functions): satellite and AI keys are read there, results are written through the service-only `registrar_verificacao` RPC, and without satellite keys the result is simulated and flagged `demonstracao`. Why: keys never reach the browser and nobody can forge or relabel a result.
- **Test files run one at a time** (`fileParallelism: false`). Why: the access tests share the demo accounts in the live database and would see each other's temporary lots.
