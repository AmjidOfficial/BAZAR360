# Bazar360 2.0 — Visual Source Study & UI Implementation Brief

**Status:** Approved design direction derived from the three visual references supplied on 9 December 2026.  
**Repository:** `AmjidOfficial/BAZAR360`  
**Working branch:** `docs/bazar360-2.0-architecture`  
**Scope:** Design interpretation and implementation requirements. This document does not authorize production deployment or changes to live data.

## 1. Source material reviewed

Three supplied visual references were inspected:

1. **Auto Choice services / landing composition** — premium automotive service panel beside a dark hero with a silver performance car.
2. **Auto Choice showroom identity and login concept** — glass-front showroom imagery, showroom profile card, business-card concepts, and a compact login panel.
3. **Bazar360 marketplace footer / navigation** — dark marketplace shell, official Bazar360 logo lockup, category/search header, location selector, account actions, primary navigation, gradient post-ad action, structured footer, newsletter panel, Auto Choice partner mark, and trust/payment strip.

These are visual references, not editable design source files. Exact font files, logo vectors, image licenses, responsive breakpoints, and component source were not included. Existing official logo assets must therefore be reused from the repository rather than recreated or replaced.

## 2. Product and brand hierarchy

Bazar360.online is the parent marketplace brand. Auto Choice is a premium automotive showroom/service partner within the ecosystem.

- **Bazar360** owns marketplace navigation, search, category discovery, seller onboarding, account, saved items, comparison, messaging, content, support, and trust.
- **Auto Choice** owns its showroom identity, vehicle inventory, premium service catalogue, inspection/conditioning offers, consignment, and showroom-specific contact paths.
- Do not make the Auto Choice identity look like the parent marketplace logo.
- Do not use third-party vehicle maker logos or copied vehicle campaign artwork as brand assets.
- Preserve the supplied official Bazar360 logo and Auto Choice assets exactly as found in the repository.

## 3. Visual direction

### Core palette

Use a deep, near-black navy base with restrained blue/cyan and warm orange accents. The reference is premium and calm, not neon.

| Token | Direction | Suggested value |
|---|---|---|
| Canvas | Deep navy-black | `#07111F` |
| Raised surface | Navy charcoal | `#101C2B` |
| Elevated surface | Slate navy | `#172638` |
| Main text | Soft white | `#F5F7FA` |
| Secondary text | Cool grey | `#AAB7C5` |
| Subtle border | Blue-grey | `#26384A` |
| Blue accent | Bazar blue | `#087EBC` |
| Cyan highlight | Bright cyan | `#48B9E8` |
| Warm accent | Copper/orange | `#F28A45` |
| Success | Muted green | `#2F9B79` |

Use a blue-to-orange gradient only for primary conversion actions such as **Post Your Ad** and **Subscribe**. Avoid gradients on every card or every heading.

### Typography

- Keep body copy highly readable at normal mobile sizes.
- Use the existing typography stack as a temporary fallback, but audit the requested SF Pro Display direction and licensing/availability before changing fonts globally.
- Use one display face and one body face. Avoid mixing many font families.
- Keep navigation labels short and use consistent weights.
- Urdu must use a proper Urdu-capable font fallback and a real RTL layout, not just right-aligned English components.

### Surfaces and components

- Header and footer use dark surfaces with thin blue-grey separators.
- Cards use subtle borders, modest corner radii, and restrained shadows.
- Avoid excessive glass blur. Reserve it for showroom identity panels or selected overlays.
- Use clear focus, hover, pressed, disabled, loading, and error states.
- Icons must be consistent in stroke and size. Do not use emoji as interface icons.

## 4. Global marketplace shell

The third reference defines the main shell.

### Desktop header

1. Official Bazar360 logo and tagline at the left.
2. Category selector.
3. Large search field with examples covering cars, bikes, brands, showrooms, and parts.
4. Location selector defaulting to **All Pakistan**.
5. Utility actions: Favorites, Compare, Messages, My Account.
6. Second navigation row: Home, Cars, Bikes, Showrooms, Spare Parts, Blog, About Us, Contact Us.
7. High-contrast **Post Your Ad** action aligned to the right.

Rules:
- Header stays compact and does not consume the first screen.
- Search is the most visually important control.
- Utility counters must reflect real state. Do not hardcode zero badges if data is available.
- All actions must work on keyboard, touch, and screen readers.
- On mobile, collapse the navigation into a compact menu and keep search and Post Ad easy to reach. Do not shrink the desktop header into tiny text.

### Footer

Use a responsive multi-column footer:
- Brand story and social links.
- Buy links.
- Sell links.
- Company links.
- Support and safety links.
- Newsletter subscription panel.
- Separate Auto Choice partner mark/lockup.
- Bottom strip for copyright, secure payments, verified sellers, support, and payment methods.

Payment logos and trust claims must only be displayed when the relevant payment methods, verification process, and support service are actually active. Do not imply secure payment processing if the marketplace only connects buyers and sellers.

## 5. Auto Choice showroom and services

### Showroom landing

The second reference suggests a premium showroom profile with:
- Large real showroom photograph or approved hero media.
- Showroom name and concise positioning.
- Location and verified contact details.
- Featured inventory.
- Seller trust/verification details.
- Direct call and WhatsApp actions where configured.
- Business-card/QR contact option only if generated from verified profile data.

### Service catalogue

The first reference suggests a service list that can include:
- Vehicle inspection report / digital health check.
- Excise services and registration assistance.
- Car detailing and rejuvenation.
- Ceramic coating and paint protection film.
- Managed sale / consignment.

Each service card must show a plain-language description, availability/location, what is included, starting price or **Request a quote**, and a clear booking/contact action. Do not imply certification or government affiliation unless verified. Inspection grades must identify the inspection provider and explain the limits of the report.

### Login concept

Use a clean, accessible sign-in panel:
- Email/phone identifier with a clear label.
- Password field with show/hide.
- Remember-me only if session behavior is defined.
- Forgot password and create account links.
- Loading, validation, rate-limit, and error states.
- Do not greet users by a hardcoded person's name.
- Do not use username/password copy if the actual Firebase flow accepts email/phone.

## 6. Responsive behavior

Design mobile-first and verify at minimum:
- 320 px narrow Android.
- 360–390 px common Android/iPhone.
- 430 px large phone.
- 768 px tablet portrait.
- 1024 px tablet landscape/small laptop.
- 1280 px desktop.
- 1440 px wide desktop.

Requirements:
- No horizontal page scroll.
- Touch targets at least 44 × 44 CSS pixels where practical.
- Search, location, post-ad, and account controls remain discoverable.
- Vehicle cards become one-column or compact two-column layouts based on available width.
- Footer columns stack in a clear reading order.
- Respect safe areas on mobile.
- Test Urdu RTL for navigation, forms, numbers, phone links, cards, and mixed English/Urdu vehicle data.

## 7. Accessibility and interaction

- Meet WCAG 2.2 AA contrast for text and controls.
- Visible keyboard focus on all interactive controls.
- Every input has a persistent label and useful error text.
- Do not communicate status by color alone.
- Respect reduced-motion preferences.
- Provide meaningful image alt text; decorative vehicle imagery uses empty alt text.
- Keep animations short and purposeful.
- Dialogs must trap focus, close predictably, and return focus to the trigger.
- Use semantic landmarks and heading order.

## 8. Repository gap analysis from source inspection

The current app already has substantial marketplace modules and Firebase-backed domain services. The supplied visuals should be applied to the existing product rather than used to justify another disconnected app.

Observed source-level gaps:

1. `src/App.tsx` still renders an invented single-letter B mark in `AnimatedLogoCycler`, rather than using the supplied official logo asset. Replace it only after locating and confirming the correct existing logo asset.
2. `src/index.css` currently imports Inter, Space Grotesk, and JetBrains Mono. This differs from the requested SF Pro Display direction and needs a deliberate typography decision.
3. The current palette is more saturated blue/purple than the restrained navy/cyan/copper treatment in the references.
4. The current root component imports a large number of feature modules directly. Route-level lazy loading and bundle measurement should be addressed as part of the UI implementation.
5. The README makes strong claims about zero-trust rules and unsigned Cloudinary uploads. Those claims are not supported by the checked-in rules: see the separate security review. Do not present these as verified security guarantees.
6. The visual references include trust/payment claims and service labels that require operational verification before release.

This is a source inspection, not a live-browser visual audit. No runtime screenshot or mobile device test was performed in this step.

## 9. Implementation sequence

### Phase A — asset and component inventory
- Locate the exact official Bazar360 and Auto Choice logo files.
- Inventory existing header, footer, search, location, auth, showroom, listing, service, and mobile navigation components.
- Map each existing component to the new design. Reuse working domain logic.
- Identify dead/duplicate components before removing anything.

### Phase B — design tokens and shared shell
- Add semantic color, typography, spacing, radius, shadow, and motion tokens.
- Rebuild the global header, mobile navigation, search/location control, and footer.
- Ensure links point to existing routes and do not create duplicate pages.

### Phase C — conversion journeys
- Simplify registration and first listing creation.
- Build a consistent listing detail and seller contact flow.
- Improve showroom profile and inventory presentation.
- Build the Auto Choice service catalogue and quote/booking journey.
- Connect favorites, compare, and messages to real application state.

### Phase D — quality and release
- Test English and Urdu, including RTL.
- Test mobile widths and keyboard accessibility.
- Verify every CTA and route.
- Run lint, production build, automated tests, and browser smoke tests.
- Review trust/payment claims and legal copy.
- Release only after staging sign-off and a rollback plan.

## 10. Acceptance checklist

- [ ] Official logos reused without modification.
- [ ] Marketplace and Auto Choice brand roles are clear.
- [ ] Desktop and mobile header work with real search and location state.
- [ ] Post Your Ad leads into a short, working listing flow.
- [ ] Favorites, Compare, Messages, and My Account are functional.
- [ ] Footer links and social links are valid.
- [ ] Newsletter has consent and a working backend path.
- [ ] Showroom profile displays verified details and inventory.
- [ ] Service cards have clear scope, price/quote, and booking/contact action.
- [ ] Login and registration match the real Firebase auth methods.
- [ ] English and Urdu layouts pass RTL checks.
- [ ] No horizontal overflow at supported widths.
- [ ] Accessibility and performance checks pass.
- [ ] No unsupported trust, certification, or payment claims.

## 11. Safety and scope guardrails

- This design brief does not authorize production deployment.
- Do not replace official logo files or remove existing assets.
- Do not change Firebase project IDs, databases, auth providers, rules, or production data as part of visual work.
- Do not introduce Supabase or a second source of truth.
- Do not remove existing features until usage and data dependencies are mapped.
- Keep implementation on the approved working branch and submit a reviewable pull request.
