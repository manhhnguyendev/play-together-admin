# Play Together Admin

Web console for the **Play Together** platform, built against the NestJS API v2.

Covers the moderation and operations surface: platform overview, users, withdrawals
(users and charities), charities, feedback, reports, flagged ratings, game catalog
(games, game types, ranks), runtime configuration, broadcasts and maintenance mode.

## Stack

React 19 · TypeScript · Vite · Ant Design 6 · TanStack Query 5 · Zustand 5 · axios · React Router 7

## Getting started

```bash
npm install
cp .env.example .env   # VITE_API_URL, defaults to http://localhost:3000/api/v2
npm run dev            # http://localhost:5174
```

The API must be running (see `play-together-be`). Seeded admin account:
`admin@playtogether.local` / `Admin@12345`.

## Scripts

```bash
npm run dev           # dev server on port 5174
npm run build         # typecheck (tsc -b) + production build
npm run lint          # oxlint
npm test              # vitest run (CI runs it)
npm run test:watch    # vitest in watch mode
npm run preview       # serve the production build
npm run api:generate  # regenerate src/api/generated from the API OpenAPI document
```

Two specs cover the parts a wrong answer would silently corrupt: the RBAC matrix in
`src/auth/permissions.ts` (which role may reach which action) and the label formatters in
`src/lib/labels.ts` — including basis-point fees, where rounding to one decimal made a "123 bps"
fee read as 1,2% and left operators reconciling money that did not add up. They run on Node, so
no AntD component is rendered; the pages themselves still need a browser pass.

## API client generation

`src/api/generated` is produced by [Orval](https://orval.dev) from
`../play-together-be/openapi.json` (override with `OPENAPI_INPUT=...`). Refresh that
file with `npm run openapi:export` in `play-together-be` while the API is running, then
run `npm run api:generate`. Generated code is excluded from linting and is safe to delete
and regenerate.

## Docker

The image is a two-stage build (Vite build, then nginx) that serves the SPA and proxies
`/api/` to the `api` service, so the browser stays same-origin and no CORS setup is needed.

```bash
docker build -t play-together-admin --build-arg VITE_API_URL=/api/v2 .
docker run -p 8080:80 play-together-admin   # expects an `api` host on port 3000
```

`VITE_API_URL` is baked at build time because Vite inlines `VITE_*` variables; rebuild after
changing it. In practice the stack is started from the root repo's `docker-compose.yml`, which
wires this container to the API and PostgreSQL.

On Windows, Git Bash rewrites a leading-slash value into a Windows path, so a manual build needs
`MSYS_NO_PATHCONV=1 VITE_API_URL=/api/v2 docker build ...` (compose passes build args itself, so
`docker compose build admin` is unaffected).

## Notes

- Giao diện tuân theo brand contract ở [`DESIGN.md`](../DESIGN.md) gốc repo (mục 5): token AntD khai
  báo một lần trong `src/theme.ts` (bản sáng + bản tối), page không chứa hex cứng; khung trang danh
  sách là `PageHeader → FilterCard → TableCard` và mọi bảng dùng `TableEmpty` tiếng Việt. Chrome của
  console (sider, header, footer, pill trạng thái, dải nhận dạng, khung bảng) là lớp CSS `pt-*` trong
  `src/index.css`, nên mọi màn cùng dùng một bộ biến `--pt-*` thay vì tự định vị riêng.
- Gạch dưới tab đang chọn (`.ant-tabs-ink-bar`) **không trượt**: AntD animate nó bằng `width`/`left`/`right`
  — ba thuộc tính layout — nên override về `transition: none`. Tab đang chọn vẫn phân biệt được vì nhãn
  của nó đổi sang màu violet; đó là lý do bỏ được chuyển động mà không mất thông tin.
- `src/lib/sections.ts` là nguồn duy nhất cho vị trí từng màn: `NAV_GROUPS` dựng menu sider,
  `SECTION_META` dựng breadcrumb trong header (`Vận hành › Đơn thuê`) và nhãn nhóm cho từng mục.
  `PageHeader` **không** in lại nhãn nhóm như kicker above h1 — một chữ ba chỗ là dấu hiệu của UI sinh
  hàng loạt. Thêm màn mới là thêm một dòng ở bảng đó.
- `TableCard` lót lưới **inside** viền card (`.pt-table-card.ant-card > .ant-card-body` = 12px 16px 16px,
  bản ≤575px còn 10px 12px 12px). Padding khai báo trong CSS chứ không phải inline `styles` để breakpoint
  giảm được nó, và vì bảng áp sát border chỉ 1px từng bị máy quét chấm là "cramped padding".
- Chế độ giao diện có ba lựa chọn **Sáng / Tối / Theo hệ thống** trong bộ chọn Segmented ở góc phải
  header, lưu trong `localStorage` (`pt_admin_theme`); mặc định là theo hệ thống và đổi theo OS ngay
  khi OS chuyển.
- Cạnh đó là nút **Màu nhấn** (glyph bảng màu) cho chọn một trong sáu sắc độ — Tím (mặc định, giữ nguyên
  từng hex đang ship), Xanh dương, Xanh cổ vịt, Xanh lá, Hổ phách, Hồng đỏ — lưu ở khóa riêng
  `pt_admin_accent` nên đổi màu không đụng chế độ sáng/tối và ngược lại. `src/accent.ts` là bảng duy nhất:
  mỗi sắc độ có hai "ramp" (sáng + tối) gồm màu lót, màu mực, nền khi chọn, nền khi hover, cặp RGB cho
  lớp wash và bốn điểm dừng của dải login/hero. `buildTheme(mode, accent)` rót ramp vào token AntD, còn
  `applyDocumentTheme` ghi mười ba biến `--pt-*` lên `documentElement`, nên `src/index.css` không còn
  literal tím nào ngoài khối khai báo biến (để trang đúng màu trước khi React chạy) và tone trạng thái
  `purple` — cái đó là dữ liệu, không phải giao diện. `designContract.spec.ts` đo lại contrast *từng sắc
  độ* trên cả hai nền (nhãn trắng trên nút, mực accent trên card/tint), nên thêm màu mới mà dưới 4.5:1 là
  test đỏ ngay.
- Header hiển thị trạng thái nền tảng thật: chip "API đang hoạt động / Đang nối API… / Mất kết nối API"
  đọc từ `GET /api/v2/health` (polling 60s) nằm ở footer. Nút thu/giãn thanh điều hướng nằm ở mép trái
  header, cùng hàng với breadcrumb.
- Dashboard có **hai phạm vi dữ liệu khác nhau, và tự nói ra**: `GET /admin/stats` không nhận tham số
  kỳ nên hàng KPI + donut "Cơ cấu trạng thái đơn" là *toàn bộ thời gian* (donut mang pill "Toàn bộ thời
  gian"); biểu đồ "Diễn biến đơn thuê" và thẻ "Trong kỳ" đọc từ `/admin/orders?from=` nên theo kỳ thật.
  Kỳ không có đơn thì biểu đồ nhường chỗ cho trạng thái rỗng thay vì vẽ trục 0-4 rồi in chữ đè lên.
- Biểu đồ "Diễn biến đơn thuê" đặt `viewBox` theo **bề rộng đo được** của thẻ, và việc đo gắn với
  **callback ref** chứ không phải effect một lần lúc mount — nhánh kỳ trống không có svg để đo, nên nếu
  chỗ đo biến mất thì lần mount sau vẫn vẽ `viewBox` cũ và toàn bộ nét + chữ trục bị kéo ngang.

- Sign-in verifies the account through `GET /admin/stats`; a `403` means the account is not an admin,
  so the tokens are discarded and the console stays on the login page.
- The access token lives in `localStorage`; a `401` triggers a single-flight refresh against
  `/auth/refresh` and the failed request is retried once. `src/api/client.ts` only owns the axios
  instance, the token session and `ApiError` — no endpoint helpers live there.
- Every request goes through the generated Orval client, re-exported by the facades in
  `src/api/admin.ts` (`authService`, `adminService`, `catalogService`, `configService`) together with
  the generated models from `src/api/types.ts`.
- Lists use `usePagedQuery`, writes use `useApiMutation`; both take their cache keys from
  `src/api/keys.ts` (`adminKeys`, `catalogKeys`, `publicConfigKey`) so a mutation invalidates every
  affected list at once. `QueryError` renders `ApiError` messages consistently.
- An avatar field accepts either a full URL or a path the API returned (`/uploads/2026-11/….png`),
  which `isStorableImageUrl()` allows and Ant Design's built-in `type: 'url'` rule used to reject.
  "Chọn ảnh" in the charity dialog posts the file to `POST /uploads` (`src/api/uploads.ts`), writes
  the returned path into the draft field and shows a preview; nothing is stored until "Đồng ý".
  `resolveAssetUrl()` in `src/lib/assets.ts` turns those paths back into loadable URLs for the
  `<Avatar>` in the user and charity tables.
- Routes are split with React Router's route-level `lazy` in `src/app/router.tsx`: each page gets its
  own chunk (the largest page is ~36 kB) and the entry chunk is ~250 kB instead of the previous
  single 1.38 MB bundle. Ant Design still accounts for a ~590 kB shared vendor chunk on first load.

- `src/__tests__/designContract.spec.ts` locks the accessibility floor described in `DESIGN.md` §5.7:
  every `.pt-status` tone in `src/index.css` must clear 4.5:1 against its own tinted pill ground, the
  dark semantic seeds must clear it *after* AntD's dark algorithm re-shades them (~0.87×), and neither
  motion token may overshoot. It reads the stylesheet through `?raw`, which is why
  `test.css: true` is set in `vite.config.ts` — Vitest stubs CSS imports otherwise and the spec would
  silently parse an empty string.

## License

MIT — see `LICENSE`. Student capstone project; verify third-party assets before commercial use.
