# Action Plan v2: Organization QR Management Platform

**Version:** 2.0  
**Date:** December 4, 2026  
**Domains:**  
- **UI Portal:** `https://tools.gitaforlife.net`  
- **Backend & Dynamic Redirect Engine:** `https://qr.gitaforlife.net`  

---

## 1. Executive Summary

This document defines **Plan v2** for finalizing and hardening the **Organization QR Management Platform**. It consolidates all scope decisions from the codebase audit:
- **Cleanup:** Remove all non-functional/unused template modules, dummy bulk actions, fake settings tabs, Audit Logs, and Logo Upload.
- **Database Persistence:** Eliminate in-memory-only API paths so all production reads/writes use urBackend MongoDB (`serverUrClient.db`).
- **Feature Fixes & Wiring:** Connect Dynamic UPI QRs to the `/pay/:slug` Smart Donation Portal, wire `TeamSwitcher` to live DB departments, implement unused backend APIs (`POST /api/admin/analytics/aggregate`, `GET /api/health`) in the UI, and add a real support contact on `/help-center` (`/help`).

---

## 2. UI Cleanup: Removing Fake / Non-Functional Elements

| # | Area / Component | Current State | Plan v2 Action | Target Files |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **User Management Bulk Actions** | Checkboxes + 4 bulk buttons (`Invite`, `Activate`, `Deactivate`, `Delete`) only run `sleep(2000)` and show fake toasts. | **Remove from UI.** Remove selection column, bulk toolbar, and multi-delete dialog. | `src/features/users/components/data-table-bulk-actions.tsx`, `users-multi-delete-dialog.tsx`, `users-columns.tsx`, `users-table.tsx` |
| 2 | **User Invite Dialog** | Sends no real email; triggers `showSubmittedData` debug popup. | **Remove from UI.** Remove "Invite User" button and dialog; retain "Add User" (`UsersActionDialog`). | `src/features/users/components/users-invite-dialog.tsx`, `users-primary-buttons.tsx`, `users-dialogs.tsx` |
| 3 | **Settings → Notifications** | Submit only calls `showSubmittedData(data)` with no backend persistence. | **Remove from UI.** Remove route, form component, and settings sidebar link. | `src/routes/_authenticated/settings/notifications.tsx`, `src/features/settings/notifications/`, `src/features/settings/index.tsx` |
| 4 | **Settings → Display** | Submit only calls `showSubmittedData(data)` and does not alter sidebar items. | **Remove from UI.** Remove route, form component, and settings sidebar link. | `src/routes/_authenticated/settings/display.tsx`, `src/features/settings/display/`, `src/features/settings/index.tsx` |
| 5 | **Settings → Appearance** | Client-side Theme & Font switcher with `showSubmittedData` debug popup. | **Keep in UI.** Retain client-side Theme & Font controls; replace debug popup with clean toast feedback. | `src/features/settings/appearance/appearance-form.tsx` |
| 6 | **Sidebar Team / Workspace Switcher** | Uses hardcoded `sidebarData.teams` with fake QR counts (`12 QR Codes`, etc.) and does not filter data. | **Fetch Live DB Data.** Load real departments & live QR counts from `departmentService.getAll()` / `qrService.getAll()`. Selecting a department scopes Dashboard, QR Directory, and Analytics for Super Admin. | `src/components/layout/team-switcher.tsx`, `src/components/layout/data/sidebar-data.ts` |
| 7 | **Unused Template Modules** | Leftover `shadcn-admin` pages (`apps`, `chats`, `tasks`, `clerk/*`) with dummy handlers. | **Remove completely.** Delete routes, feature folders, and unused components/tests. | `src/routes/_authenticated/apps/`, `chats/`, `tasks/`, `src/routes/clerk/`, `src/features/apps/`, `chats/`, `tasks/` |

---

## 3. Unused Backend APIs → UI Integration

| # | Endpoint | Backend Status | Plan v2 UI Implementation | Target Files |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `POST /api/admin/analytics/aggregate` | Implemented in `server/index.ts` & `analyticsService.runAggregation()`, unused in UI. | **Implement in UI.** Wire `analyticsService.runAggregation()` into Scan Analytics (`/analytics`) to power live MongoDB/urBackend aggregation queries (department/QR/time breakdown). | `src/features/analytics/index.tsx`, `src/services/analytics-service.ts` |
| 2 | `GET /health` & `GET /api/health` | Implemented in `server/index.ts`, unused in UI. | **Implement in UI.** Add a live System Health Status indicator (Backend & Redirect Engine online/offline check) in the Dashboard / Settings / Header. | `src/lib/api-client.ts`, `src/features/dashboard/index.tsx` or `src/components/layout/header.tsx` |

---

## 4. Incomplete & Pending Features Resolution

| # | Feature / Gap | Current State | Plan v2 Decision & Implementation |
| :--- | :--- | :--- | :--- |
| 1 | **Audit Logs (`/audit-logs`)** | Shows 5 hardcoded `sampleLogs`; no backend API or DB logging. | **Remove.** Not required at this stage. Remove route, `src/features/audit-logs/`, and sidebar nav item. |
| 2 | **Custom Logo Upload (QR Studio)** | Encodes uploaded logo as Base64 via `FileReader.readAsDataURL`. | **Remove.** Remove logo upload input, preset emblems, and logo size/margin controls from `qr-logo-frame-panel.tsx` and `QrPreviewCard`. Retain frame banner styling. |
| 3 | **Edit Existing QR Design / Style** | Only Name & Destination URL are editable (`QrEditDestinationDialog`). | **Not Required.** No changes needed; keep existing Destination URL & Name editing flow. |
| 4 | **In-Memory-Only Backend Data** | `GET /api/public/donation/:slug` and fallback paths rely on `inMemoryQrCodes` / `inMemoryScans`. | **Move 100% to DB.** Update `GET /api/public/donation/:slug` and all admin endpoints in `server/index.ts` to query & persist against urBackend MongoDB (`serverUrClient.db`) as primary source of truth. |
| 5 | **Dynamic UPI → Smart Donation Portal** | Dynamic + UPI QR saves raw `upi://pay...` as `destinationUrl`, bypassing `/pay/:slug`. | **Fix Flow.** When saving Dynamic + UPI QR in `create.tsx`, set `destinationUrl` to `https://tools.gitaforlife.net/pay/{shortCode}` (using `VITE_APP_URL` / origin) and persist `donationConfig` in `qr_codes`. Scanning hits `/r/{shortCode}` → logs scan → 302 redirects to `/pay/{shortCode}` → loads DB `donationConfig` → launches `upi://pay` intent. |
| 6 | **Help Center (`/help-center` & `/help`)** | Renders `ComingSoon` placeholder. | **Update with Support Email.** Replace `ComingSoon` with a clean Help & Support page featuring direct `mailto:yashpouranik1245@gmail.com` contact button and route support for `/help` & `/help-center`. |
| 7 | **Unused Template Pages (`apps`, `chats`, `tasks`, `clerk`)** | Present in codebase outside main sidebar. | **Remove Them.** Delete all unused routes, feature directories, and orphaned test files. |

---

## 5. Execution Order & Verification Checklist

1. **Phase 1 — Cleanup & Removals:**
   - Delete unused template routes/features (`apps`, `chats`, `tasks`, `clerk`), `audit-logs`, Settings `notifications` & `display`, User bulk actions & invite dialog, and QR logo upload controls.
   - Clean up `sidebar-data.ts` and `settings/index.tsx` navigation links.
2. **Phase 2 — Help Page & Appearance Polish:**
   - Update `/help-center` (and add `/help` route) with `mailto:yashpouranik1245@gmail.com`.
   - Remove debug `showSubmittedData` popup from `appearance-form.tsx`.
3. **Phase 3 — Backend DB-First & Dynamic UPI Fix:**
   - Update `GET /api/public/donation/:slug` and server handlers in `server/index.ts` to read/write directly from urBackend MongoDB (`serverUrClient.db`), removing in-memory-only reliance.
   - Fix Dynamic + UPI QR creation in `src/features/qr-codes/create.tsx` to target `/pay/{shortCode}`.
4. **Phase 4 — Live Workspace Switcher & Unused APIs in UI:**
   - Replace hardcoded `sidebarData.teams` in `TeamSwitcher` with live departments & QR counts from DB and wire department scoping.
   - Integrate `POST /api/admin/analytics/aggregate` in `/analytics` and `GET /api/health` status badge in the UI.
5. **Phase 5 — Build & Verification:**
   - Run `pnpm build` (`tsc -b && vite build`) with 0 TypeScript/Vite errors.
   - Verify live endpoints (`/api/health`, `/api/public/donation/:slug`, `/api/admin/analytics/aggregate`, `/r/:shortCode`).
   - Push to both remotes (`origin` and `deploy-org`).
