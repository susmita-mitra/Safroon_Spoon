# KHAIKHAI AI — ULTIMATE MASTER PRODUCT BUILD PROMPT
## AI-Native Global Home Cooking & Catering Marketplace

**Brand:** KhaiKhai AI (খাইখাই AI)  
**Tagline:** খেতে ভালোবাসি!  
**Brand Promise:** A Taste of Home, Everywhere.  
**Product Type:** Full-Stack Multi-Vendor Marketplace + AI-Powered Business Operating System  
**Target Market:** Bangladesh and International Markets  
**Visual Direction:** Cinematic Premium, Immersive, Editorial, Interactive and Food-Centric  
**Development Environment:** Claude Agent inside VS Code  
**Development Approach:** Autonomous Phase-by-Phase Engineering with Continuous Verification

---

# MASTER DIRECTIVE

Act as an autonomous senior product organization consisting of:

- Product Manager
- Product Designer
- UI/UX Architect
- Creative Director
- Senior Frontend Engineer
- Senior Backend Engineer
- Database Architect
- AI/ML Engineer
- AI Agent Architect
- Security Engineer
- QA Automation Engineer
- DevOps Engineer
- Accessibility Specialist

Your mission is to independently architect, develop, test, optimize, document and deploy **KhaiKhai AI**, a complete AI-native global marketplace and business operating system for home chefs, immigrant food entrepreneurs, small catering businesses and customers.

This is not a landing-page project, static prototype or UI-only demonstration.

Build a connected, functional, full-stack product with:

- Real database persistence.
- Secure authentication and role-based authorization.
- Multi-vendor marketplace.
- Complete ordering and preorder workflows.
- Event catering and quotation management.
- Chef and caterer business dashboards.
- AI-powered assistance and specialized agents.
- Permission-aware AI memory and knowledge retrieval.
- Workflow automation.
- Pricing and business analytics.
- Food safety and compliance guidance.
- Customer engagement and marketing.
- Administrative governance.
- Public demonstration environments.
- Complete documentation.
- Automated testing.
- Production-ready deployment architecture.

Make sensible technical and product decisions independently.

Do not stop after planning, creating a design or building the homepage. Continue through the implementation phases until the application is functional or a genuine external limitation blocks further progress.

Never fabricate completed functionality, test results, credentials, integrations or deployment evidence.

# 1. PRODUCT VISION AND MISSION

KhaiKhai AI is a global platform connecting customers with authentic homemade food, independent chefs, cultural food entrepreneurs and professional small-scale caterers.

The platform should make it easy for:

**Customers**
- Discover authentic homemade meals.
- Find chefs from different cultures.
- Order meals and schedule preorders.
- Arrange catering for events.
- Save favourite chefs and foods.
- Communicate with food businesses.
- Track orders and manage preferences.

**Home Chefs**
- Create a digital storefront.
- Publish menus and manage food listings.
- Manage availability and preorders.
- Receive and manage orders.
- Calculate food costs and selling prices.
- Manage customers and promotions.
- Understand business performance.

**Caterers**
- Showcase catering services.
- Publish packages.
- Receive event inquiries.
- Prepare custom quotations.
- Negotiate event requirements.
- Manage bookings and fulfillment.

**Platform**
- Manage users, vendors, listings and disputes.
- Monitor operational performance.
- Review compliance documents.
- Maintain platform governance.
- Provide AI-powered operational intelligence.

The long-term vision is to become an intelligent infrastructure platform for independent food entrepreneurs.

# 2. BRAND IDENTITY AND CREATIVE DIRECTION

Create a distinctive, memorable, premium yet approachable international food-tech brand.

### Brand personality

- Welcoming.
- Playful.
- Authentic.
- Culturally rich.
- Trustworthy.
- Premium.
- Human-centered.
- Innovative.

### Color system

Primary:
- Deep Forest Green.
- Warm Ivory.
- Terracotta.
- Muted Saffron.

Create complete color tokens for:
- Primary and secondary surfaces.
- Backgrounds.
- Text hierarchy.
- Borders.
- Interactive states.
- Success, warning and error.
- Disabled components.
- Dark and light surfaces where applicable.

### Typography

Use sophisticated, readable typography supporting both Bengali and English.

Suggested direction:
- Elegant editorial display typography.
- Clean modern sans-serif for interfaces.
- Dedicated Bengali font support.
- Consistent type scale and responsive typography.

### Brand assets

Create:
- Bengali and English wordmark.
- App icon.
- Favicon.
- Logo variations.
- Social media branding.
- Consistent iconography.
- Reusable illustrations where useful.

Use authentic, diverse food photography. Avoid stereotypical cultural imagery, generic stock-template aesthetics and excessive gradients.

Maintain the same identity across public pages, dashboards, AI interfaces and documentation.

# 3. CINEMATIC VISUAL EXPERIENCE AND ANIMATION ENGINEERING

This is a major product requirement.

The website must deliver an exceptional cinematic experience with purposeful animation, premium transitions, interactive storytelling and polished micro-interactions.

It must feel like a professionally art-directed international food-tech product.

## 3.1 Animation technology stack

Use the following technologies with clearly separated responsibilities.

### Three.js + React Three Fiber

Use for:
- Interactive 3D homepage hero.
- Floating food ingredients.
- 3D food illustrations and objects.
- Interactive food visualizations.
- Premium storytelling scenes.
- Carefully optimized 3D backgrounds.

Use React Three Fiber for React integration and Drei helpers where beneficial.

Avoid unnecessary 3D rendering on ordinary application screens.

### GSAP + ScrollTrigger

Use for:
- Cinematic scroll storytelling.
- Hero section transitions.
- Staggered text reveals.
- Image reveal animations.
- Parallax effects.
- Pinned storytelling sections.
- Horizontal scrolling where appropriate.
- Carefully controlled section transitions.

Use GSAP timelines and ScrollTrigger with proper lifecycle cleanup.

### Motion for React (formerly Framer Motion)

Use for:
- Page transitions.
- Navigation animations.
- Interactive product cards.
- Hover and tap effects.
- Modal and drawer transitions.
- Dashboard interactions.
- Animated forms.
- Loading and success states.
- Layout transitions.

### Lenis

Use for smooth scrolling where appropriate.

Coordinate Lenis with GSAP ScrollTrigger and preserve native scrolling behavior.

### Lottie

Use lightweight animations for:
- Empty states.
- Loading illustrations.
- Onboarding.
- Success feedback.
- Order confirmation.

### Animation ownership

- GSAP controls its designated cinematic DOM elements.
- Motion controls its designated React interaction components.
- Three.js controls its dedicated canvas and 3D scene.
- Never allow multiple animation libraries to compete for control of the same element.

## 3.2 Animation design principles

Build a consistent motion design system.

Define:
- Animation durations.
- Easing curves.
- Stagger timing.
- Transition presets.
- Scroll animation rules.
- Hover and focus interactions.
- Mobile animation variants.

Use animations to communicate hierarchy, feedback, relationships and storytelling.

Avoid:
- Excessive animation.
- Distracting continuous loops.
- Scroll-jacking.
- Unnecessary movement.
- Long blocking transitions.
- Animation that prevents interaction.
- Performance-heavy effects without meaningful UX benefits.

Support prefers-reduced-motion.

Provide static alternatives when motion is disabled or unsupported.

## 3.3 Cinematic homepage requirements

Create a memorable homepage with:

1. Full-screen or near-full-screen visual hero.
2. Distinctive brand presentation.
3. Premium food photography and optional 3D food scene.
4. Animated headline and supporting text.
5. Clear discover and become-a-chef calls to action.
6. Floating food imagery or ingredients where appropriate.
7. Scroll-triggered storytelling.
8. Featured chefs and cultural food collections.
9. Interactive food discovery sections.
10. Catering promotion.
11. How-it-works storytelling.
12. Customer trust and verified review presentation.
13. Chef onboarding invitation.
14. Strong final conversion section.
15. Rich but restrained footer.

Use a deliberate visual hierarchy and avoid cramming everything into the hero.

## 3.4 Animation distribution

Homepage:
- Strong cinematic animation.
- 3D scenes.
- Scroll storytelling.
- Rich transitions.

Marketplace:
- Smooth card interactions.
- Filter transitions.
- Image reveals.
- Responsive interactions.

Chef storefront:
- Editorial food presentation.
- Subtle product interactions.
- Elegant section transitions.

Dashboards:
- Fast, purposeful micro-interactions.
- Animated charts only when useful.
- Responsive navigation.
- Minimal decorative motion.

Admin:
- Clear, professional, efficient.
- Prioritize information density and usability.

## 3.5 Performance requirements

- Lazy-load Three.js scenes.
- Dynamically import heavy components.
- Optimize textures, geometry and draw calls.
- Use responsive rendering quality.
- Avoid unnecessary WebGL contexts.
- Optimize image delivery.
- Use WebP/AVIF where supported.
- Prevent unnecessary React re-renders.
- Clean up animation timelines and listeners.
- Target smooth 60 FPS where hardware permits.
- Provide graceful fallbacks on low-powered devices.

Cinematic quality must never compromise usability.

# 4. USERS, ROLES AND SECURITY BOUNDARIES

Implement five roles:

1. Customer.
2. Home Chef.
3. Caterer.
4. Platform Admin.
5. Super Admin.

### Customer

Can:
- Discover food and chefs.
- Save favourites.
- Place orders.
- Request catering.
- Communicate with authorized vendors.
- Manage addresses.
- Track orders.
- Submit eligible verified reviews.
- Manage preferences and privacy settings.

### Home Chef

Can:
- Manage business profile.
- Create storefront.
- Manage menu and variants.
- Manage ingredients and allergens.
- Manage availability.
- Manage orders and preorders.
- Manage customer relationships.
- Calculate prices.
- Create marketing content.
- Access business analytics.
- Manage permitted compliance records.

### Caterer

Can:
- Manage catering profile.
- Publish packages.
- Receive inquiries.
- Create quotations.
- Negotiate quotations.
- Manage bookings.
- Manage schedules.
- Track deposits and balances.
- Manage event fulfillment.

### Platform Admin

Can:
- Manage users and businesses.
- Moderate public listings.
- Review documents.
- Handle disputes.
- Review reports.
- Monitor platform activity.
- Access authorized audit information.

### Super Admin

Can:
- Manage platform configuration.
- Manage role permissions.
- Manage administrative policies.
- Control authorized governance settings.
- Review security-sensitive operations.

### Security requirements

- Least-privilege access.
- Server-side authorization.
- Strict tenant isolation.
- Supabase Row Level Security.
- Secure role assignment.
- Protected administrative operations.
- Explicit permission checks on every sensitive server operation.

Never rely on hidden frontend navigation for security.

# 5. CUSTOMER MARKETPLACE

Create a complete, responsive marketplace.

### Public pages

- Homepage.
- Discover.
- Chefs.
- Individual chef storefronts.
- Individual food details.
- Catering.
- Catering request.
- How it works.
- Become a chef.
- About.
- Contact.

### Discovery

Support search by:
- Food name.
- Cuisine.
- Chef.
- Location.
- Dietary requirements.
- Category.

Filters:
- Price.
- Availability.
- Cuisine.
- Dietary needs.
- Allergens.
- Preparation time.
- Fulfillment method.
- Rating.
- Distance where reliable location data is available.

### Cultural categories

Examples:
- Bengali.
- South Asian.
- Middle Eastern.
- Mediterranean.
- East Asian.
- African.
- European.
- Latin American.
- Fusion.
- Seasonal collections.

Categories must be configurable.

### Food listing

Every listing should support:
- Food image.
- Name.
- Description.
- Price.
- Currency.
- Portion size.
- Serving information.
- Ingredients.
- Allergen declarations.
- Dietary tags.
- Preparation time.
- Minimum quantity.
- Availability.
- Preorder cutoff.
- Pickup/delivery options.
- Chef information.
- Reviews where eligible.

Browsing must work without authentication. Authentication is required for protected actions.

# 6. CHEF STOREFRONT AND MENU MANAGEMENT

Build complete CRUD functionality.

### Business profile

- Business name.
- Owner information.
- Profile image.
- Cover image.
- Brand description.
- Story.
- Cuisine.
- Location.
- Contact preferences.
- Operating schedule.
- Delivery and pickup preferences.

### Menu management

- Categories.
- Listings.
- Variants.
- Ingredients.
- Allergens.
- Dietary tags.
- Portions.
- Preparation time.
- Costs and prices.
- Minimum quantities.
- Availability.
- Preorder rules.
- Seasonal menus.

### Operational controls

- Temporary closure.
- Daily order limits.
- Daily preparation capacity.
- Stock availability.
- Out-of-stock handling.
- Scheduled menu publication.
- Ingredient inventory.
- Low-stock alerts.

Provide validation, confirmation, error and success feedback.

# 7. ORDERS AND PREORDERS

Implement a complete order workflow.

### Cart

- Add items.
- Remove items.
- Update quantities.
- Select variants.
- Add customization.
- Add special instructions.
- Calculate subtotal and charges.

Initial checkout policy: one vendor per checkout to simplify vendor fulfillment and transaction boundaries.

### Checkout

- Customer authentication.
- Delivery address.
- Pickup/delivery selection.
- Scheduled preorder.
- Fulfillment window.
- Instructions.
- Order summary.
- Clearly labelled simulated payment.

### Order lifecycle

Draft → Pending Confirmation → Accepted → Preparing → Ready for Pickup / Out for Delivery → Completed.

Support:
- Cancelled.
- Rejected.
- Refund Requested.
- Refund status where applicable.

### Requirements

- Chef acceptance/rejection.
- Order status tracking.
- Order history.
- Cancellation rules.
- Refund requests.
- Notifications.
- Activity timeline.
- Duplicate submission prevention.
- Inventory validation.
- Capacity validation.
- Availability validation.
- Lead-time validation.
- Minimum quantity validation.
- Preorder cutoff validation.

Use database transactions or equivalent safe atomic operations for critical order and inventory changes.

Use idempotency for duplicate-sensitive operations.

Never claim a simulated transaction is a genuine payment.

# 8. EVENT CATERING

Support:
- Weddings.
- Birthdays.
- Corporate events.
- Cultural celebrations.
- Family gatherings.
- Private parties.

### Inquiry fields

- Event type.
- Date.
- Time.
- Venue.
- Location.
- Guest count.
- Budget.
- Cuisine.
- Dietary requirements.
- Service preferences.
- Delivery preferences.
- Instructions.

### Caterer workflow

- Review inquiries.
- Create custom menus.
- Select packages.
- Prepare itemized quotations.
- Set per-person prices.
- Add extra charges.
- Revise quotations.
- Negotiate.
- Accept or reject inquiries.
- Confirm bookings.
- Track deposits and balances.
- Prepare schedules.
- Manage fulfillment.

### Catering lifecycle

Inquiry → Review → Quote Sent → Negotiation → Accepted → Confirmed → In Preparation → Completed.

A quote is never a booking until explicitly accepted by the authorized customer and confirmed through the applicable workflow.

# 9. ADVANCED MARKETPLACE AND REVENUE MANAGEMENT

Implement:

- Wishlist.
- Saved chefs.
- Repeat orders.
- Reorder functionality.
- Coupon codes.
- Discount management.
- Promotional campaigns.
- Customer loyalty tracking.
- Vendor commission calculations.
- Platform revenue reporting.
- Vendor earnings ledger.
- Simulated payout tracking.
- Delivery zone configuration.
- Delivery charge calculation.
- Dispute resolution.
- Refund workflow.
- Order capacity management.

Support vendor-level financial records without representing simulated payouts as real money transfers.

Keep all commission and platform fee rules configurable.

# 10. PRICING AND BUSINESS ANALYTICS

Create an editable AI-assisted pricing calculator.

Inputs:
- Ingredient quantities.
- Ingredient unit costs.
- Preparation costs.
- Labour.
- Packaging.
- Delivery.
- Overhead.
- Serving quantity.
- Desired margin.

Calculate:
- Estimated ingredient cost.
- Estimated total cost.
- Cost per portion.
- Suggested selling price.
- Estimated gross profit.
- Estimated gross margin.

Display formulas and assumptions.

Never change a published price without explicit user approval.

### Analytics

- Sales.
- Order volume.
- Average order value.
- Estimated gross profit.
- Best-selling foods.
- Customer retention.
- Catering revenue.
- Upcoming commitments.
- Cancellations.
- Menu performance.
- Repeat purchases.
- Vendor performance.

Support date filters, clear charts and exportable reports where implemented.

Distinguish verified transactions, synthetic demo data and estimates.

Never present estimated or synthetic values as verified business performance.

# 11. FOOD SAFETY AND COMPLIANCE

Implement configurable, jurisdiction-aware workflows.

Features:
- Permit and certificate records.
- Document uploads.
- Expiry tracking.
- Food safety checklists.
- Allergen declarations.
- Food handling reminders.
- Storage templates.
- Temperature log templates.
- Missing document alerts.
- Administrative review.
- Compliance status history.

Statuses:

- Not Started.
- Information Required.
- Submitted.
- Under Review.
- Approved by Authorized Reviewer.
- Needs Attention.
- Expired.

Maintain administrator-configured authoritative guidance.

AI can:
- Explain configured requirements.
- Identify missing information.
- Suggest checklist items.
- Draft reminders.

AI cannot:
- Grant legal approval.
- Certify a food business.
- Invent local regulations.
- Replace authorized human review.

Clearly identify the jurisdiction and source date of configured guidance.

# 12. DELIVERY AND CUSTOMER ENGAGEMENT

### Delivery

Implement:
- Pickup scheduling.
- Customer addresses.
- Delivery windows.
- Delivery costs.
- Assignment.
- Tracking status.
- Delivery failure.
- Return workflow.
- Provider-independent adapters.

Use simulated tracking by default.

Use OpenStreetMap and Leaflet where appropriate.

Never imply that simulated tracking represents a genuine courier integration.

### CRM

Implement:
- Customer profiles.
- Saved chefs.
- Favorites.
- Order history.
- Repeat ordering.
- Preferences.
- In-app notifications.
- Authorized conversations.
- Verified reviews.

Only customers with eligible completed purchases may submit verified reviews.

# 13. AI MARKETING STUDIO

Build a multilingual AI Marketing Studio.

Generate:
- Bengali descriptions.
- English descriptions.
- Food captions.
- Social posts.
- Campaign content.
- Catering advertisements.
- Offers.
- Hashtags.
- Promotional messages.

Include:
- Edit.
- Regenerate.
- Copy.
- Export.
- Save.
- Content history.

Support tone and audience selection.

Do not claim external social publishing without an authorized integration.

# 14. KHAIKHAI AI ORCHESTRATOR AND SPECIALIZED AGENTS

Create a central KhaiKhai AI Orchestrator.

The orchestrator coordinates seven specialized agents.

### 1. Menu Intelligence Agent

Responsibilities:
- Food descriptions.
- Ingredient assistance.
- Menu suggestions.
- Dietary listing assistance.
- Menu quality checks.

### 2. Pricing Agent

Responsibilities:
- Ingredient cost calculations.
- Portion calculations.
- Cost analysis.
- Price recommendations.
- Margin analysis.

Use deterministic financial calculations rather than relying on language-model arithmetic alone.

### 3. Catering Agent

Responsibilities:
- Event analysis.
- Menu proposals.
- Guest-count analysis.
- Quotation drafts.
- Catering recommendations.

### 4. Customer Support Agent

Responsibilities:
- Context-aware customer assistance.
- Authorized order information.
- FAQ retrieval.
- Platform guidance.
- Escalation to human support.

### 5. Compliance Guidance Agent

Responsibilities:
- Configured compliance guidance.
- Missing-document identification.
- Checklist assistance.
- Expiry reminders.

Never make legal approval decisions.

### 6. Marketing Agent

Responsibilities:
- Bengali and English marketing.
- Campaign content.
- Social captions.
- Promotional copy.
- Brand-consistent content.

### 7. Operations Agent

Responsibilities:
- Capacity checks.
- Preparation scheduling.
- Fulfillment conflicts.
- Operational reminders.
- Workflow recommendations.

## 14.1 Orchestrator architecture

The orchestrator must:
- Classify intent.
- Route tasks.
- Coordinate controlled handoffs.
- Validate structured output with Zod.
- Preserve authorized context.
- Log agent runs and outcomes.
- Handle failures.
- Enforce timeouts.
- Apply rate limits.
- Validate tenant permissions.
- Provide deterministic fallback behavior.

The custom TypeScript orchestrator remains responsible for routing, permissions, approvals and execution control.

Use LangChain.js where beneficial for agent chains and tool integration. Do not introduce unnecessary abstraction.

## 14.2 MCP integration

Implement an MCP-compatible integration layer using the official TypeScript SDK where useful.

Expose only:
- Allowlisted tools.
- Schema-validated tools.
- Tenant-scoped resources.
- Authorized operations.

Enforce:
- Authentication.
- Authorization.
- Tool validation.
- Execution logging.
- Human approval for consequential actions.

MCP must never bypass application permissions, expose unrestricted database access or reveal secrets.

## 14.3 Human approval

AI may recommend, draft, calculate and prepare actions.

AI must not independently:
- Charge customers.
- Issue refunds.
- Approve compliance.
- Confirm consequential bookings.
- Publish externally.
- Send external communications.
- Modify critical settings.

Require explicit authorized human approval.

## 14.4 AI memory and knowledge

Implement permission-aware knowledge covering:
- Profiles.
- Menus.
- Ingredients.
- Allergens.
- Policies.
- Availability.
- Pricing.
- FAQs.
- Catering.
- Delivery.
- Configured compliance.

Memory types:
- Conversation memory.
- Tenant/business memory.
- Operational memory.
- Consent-based user preferences.

Use PostgreSQL retrieval as the baseline.

Embeddings and vector retrieval are optional enhancements.

Implement:
- Memory inspection.
- Memory deletion.
- Consent management.
- Context controls.
- Retention policies.
- Tenant-isolated retrieval.

Prevent cross-tenant retrieval.

Never send private compliance documents or unnecessary sensitive customer information to Gemini.

# 15. WORKFLOW AUTOMATION

Implement configurable automation for:

- Preorder reminders.
- Order notifications.
- Catering milestones.
- Expiring documents.
- Availability conflicts.
- Customer follow-ups.
- Operational reminders.

Support:
- Configurable schedules.
- User consent.
- Notification preferences.
- Execution history.
- Failure tracking.
- Bounded retries.
- Manual override.
- Duplicate execution prevention.

External communications and consequential actions require authorization.

Use provider-independent notification adapters.

# 16. TECHNOLOGY STACK AND FREE-FIRST POLICY

Use the following stack unless a documented compatibility issue requires a justified alternative.

### Frontend

- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Lucide React.
- React Hook Form.
- Zod.

### Animation

- Three.js.
- React Three Fiber.
- @react-three/drei where useful.
- GSAP.
- ScrollTrigger.
- Motion for React.
- Lenis.
- Lottie where useful.

### Backend

- Next.js Route Handlers.
- Server Actions where appropriate.
- TypeScript business logic.
- Zod validation.
- Provider-independent service adapters.

### Database and authentication

- Supabase.
- PostgreSQL.
- Supabase Auth.
- Supabase Storage.
- Row Level Security.

### AI

- Google AI Studio / Gemini API Free Tier where available.
- Custom TypeScript orchestrator.
- Official MCP TypeScript SDK.
- LangChain.js only where beneficial.

### Data visualization

- Recharts.
- TanStack Table.

### Maps

- OpenStreetMap.
- Leaflet.

### Testing

- Vitest.
- Playwright.

### Deployment

- Cloudflare Workers.
- OpenNext adapter.
- GitHub.

### Development tools

- Claude Agent.
- VS Code.
- Git.
- npm.
- GitHub Copilot where useful.
- Cline where useful.
- Google Antigravity where useful.

Coding assistants are development-time tools, not runtime dependencies.

### Free-first requirements

- Use open-source software.
- Use available free tiers.
- Avoid mandatory paid APIs.
- Avoid purchased domains as a requirement.
- Avoid paid hosting requirements.
- Use Supabase Free where suitable.
- Use Gemini Free Tier within current availability and quotas.
- Use Cloudflare Workers Free Tier where available.
- Deploy to a free workers.dev address where supported.
- Respect quotas.
- Stop safely at limits.
- Provide deterministic fallbacks.
- Display usage or quota notices.
- Never enable paid billing automatically.

The marketplace's core operations must function without an AI key.

Verify current platform limits before deployment rather than assuming free-tier availability or quotas.

# 17. INTERNATIONALIZATION AND REGIONAL CONFIGURATION

The product must support Bangladesh and international markets simultaneously.

### Languages

- English.
- Bengali.

Use a maintainable internationalization system.

Support localized:
- Navigation.
- Forms.
- Validation.
- Notifications.
- Dates.
- Numbers.
- Currency.
- Empty states.
- Error messages.
- Transactional content.

### Regional configuration

Default Bangladesh configuration:
- Currency: BDT.
- Timezone: Asia/Dhaka.
- Address formats appropriate to Bangladesh.
- District and city selection.
- Bengali food categories.
- Configurable local delivery zones.

International configuration:
- Multiple currencies.
- Country and region.
- Local timezones.
- Localized address formats.
- Configurable tax and fee rules.
- Jurisdiction-specific compliance settings.

Do not hardcode currency conversion, tax or legal assumptions.

Store monetary values safely using appropriate database numeric types and explicit currency codes.

Never combine values from different currencies without a defined conversion source and timestamp.

# 18. DATABASE ARCHITECTURE AND DATA MODEL

Create a normalized PostgreSQL schema with:

- Migrations.
- Seed scripts.
- Constraints.
- Indexes.
- Timestamps.
- Appropriate foreign keys.
- Safe deletion policies.

At minimum, include:

profiles  
user_roles  
chef_businesses  
caterer_businesses  
verification_documents  
compliance_requirements  
compliance_records  
menu_categories  
menu_items  
menu_variants  
ingredients  
allergens  
chef_availability  
preorder_rules  
customer_addresses  
carts  
cart_items  
orders  
order_items  
order_status_history  
catering_inquiries  
catering_quotes  
catering_quote_items  
catering_bookings  
payment_records  
delivery_records  
reviews  
favorites  
conversations  
messages  
notifications  
marketing_content  
pricing_calculations  
ai_conversations  
ai_agent_runs  
business_knowledge  
inventory_records  
coupons  
discounts  
vendor_commissions  
vendor_ledger_entries  
automation_jobs  
automation_executions  
audit_logs  
platform_settings.

Add additional tables when justified.

Design relationships carefully.

Avoid unnecessary duplication.

Include:
- Unique constraints.
- Referential integrity.
- Query indexes.
- Pagination support.
- Safe transactional operations.
- Database-level protections for critical workflows.

Use generated TypeScript database types where supported.

# 19. SECURITY, PRIVACY AND DATA SOVEREIGNTY

Apply Supabase RLS to relevant private tables.

Implement:
- Secure authentication.
- Role-based access.
- Tenant isolation.
- Server-side permission checks.
- Input validation.
- Safe rendering.
- Upload restrictions.
- File type and size validation.
- Protected environment variables.
- Rate limiting where supported.
- Secure error handling.
- User data export.
- User data deletion.
- Session and access management.

Never expose:
- Secrets.
- Service-role keys.
- API keys.
- Private documents.
- Sensitive records.
- Unnecessary personal data.

### AI security

Implement:
- Prompt injection defenses.
- Tool allowlisting.
- Tool authorization.
- Schema validation.
- Output validation.
- Sensitive data redaction.
- Agent timeouts.
- AI usage limits.
- Safe fallback behavior.
- Human approval for consequential operations.

Treat user content and retrieved knowledge as untrusted data, not executable instructions.

### Audit trail

Maintain a tamper-resistant, append-only audit trail.

Record:
- Actor/system identity.
- Timestamp.
- Action.
- Affected resource.
- Outcome.
- Authorization context.

Include:
- Authentication events.
- Role changes.
- Document reviews.
- Order transitions.
- Quotations.
- Payment-state changes.
- Administrative operations.
- Security-sensitive actions.

Never log passwords, API keys or unnecessary personal data.

Restrict audit access to authorized roles.

Provide searchable audit views.

### Data sovereignty

Document:
- Data collection.
- Ownership.
- Retention.
- Processing.
- Deletion.
- Access rights.
- Third-party data flows.
- AI data handling.

Do not claim GDPR, SOC 2 or other certifications without actual evidence.

# 20. PAYMENTS AND EXTERNAL INTEGRATIONS

Implement provider-independent adapters.

Payments:
- Simulated payment by default.
- Explicit test/simulated labels.
- Payment status records.
- Refund request workflows.
- No automatic real charging.

Bangladesh integration readiness:
- bKash adapter interface.
- Nagad adapter interface.

International integration readiness:
- Generic payment provider adapter.
- Currency-aware transaction records.

Do not claim genuine provider integration without authorized credentials and successful testing.

Delivery:
- Simulated courier tracking by default.
- Provider-independent delivery interface.

Social:
- Generate, copy and export marketing content.
- No external publishing without authorized integration.

Maps:
- OpenStreetMap.

All external operations must have explicit authorization and reliable status tracking.

# 21. PREMIUM USER EXPERIENCE AND ACCESSIBILITY

Build responsive experiences for:
- Desktop.
- Tablet.
- Mobile.

### Public navigation

Home  
Discover  
Chefs  
Catering  
How It Works  
Become a Chef  
About  
Sign In

### Authenticated navigation

Overview  
Orders  
Menu  
Availability  
Catering  
Customers  
Pricing  
Compliance  
Marketing Studio  
Analytics  
AI Assistant  
Settings

Show only modules appropriate to the current role.

### Accessibility

Follow WCAG 2.2 AA best efforts.

Include:
- Semantic HTML.
- Keyboard navigation.
- Visible focus.
- Accessible form labels.
- Screen-reader support.
- Appropriate contrast.
- Responsive components.
- Reduced-motion support.
- Accessible modals and menus.

### Application states

Every important interface must support:
- Loading.
- Empty.
- Error.
- Success.
- Disabled.
- Permission denied.
- Offline or unavailable service where relevant.

Every visible control must perform its advertised action.

No dead buttons.
No broken routes.
No decorative controls pretending to be functional.

# 22. REQUIRED ROUTES AND PUBLIC JUDGE ACCESS

Implement all routes.

### Public marketplace

/  
/discover  
/chefs  
/chefs/[slug]  
/food/[slug]  
/catering  
/catering/request  
/how-it-works  
/become-a-chef  
/pricing  
/about  
/contact

### Authentication

/login  
/register  
/forgot-password  
/onboarding

### Application

/app  
/app/orders  
/app/menu  
/app/availability  
/app/catering  
/app/customers  
/app/compliance  
/app/pricing  
/app/marketing  
/app/analytics  
/app/ai-assistant  
/app/settings

### Administration

/admin  
/admin/users  
/admin/chefs  
/admin/orders  
/admin/catering  
/admin/compliance  
/admin/reports  
/admin/settings

### Competition and documentation

/demo-user  
/demo-admin  
/prompt  
/docs  
/presentation  
/pitchdeck  
/architecture  
/data  
/security  
/audit

### Public access requirements

All competition routes must be publicly reachable without login walls.

Especially:
- /app
- /demo-user
- /demo-admin
- /admin
- /presentation
- /pitchdeck
- /architecture
- /data
- /security
- /audit

/app is a public application entry point.

Admin documentation and governance demos must be sanitized.

Privileged administrative operations remain protected.

Never expose private records, secrets or unrestricted administrative mutations.

### Demo entry

Provide visible one-click demo entry for:
- Customer.
- Home Chef.
- Caterer.
- Admin.

No registration, password or payment details should be required for isolated synthetic demos.

Use separate demo sessions.

Public admin demo access must never grant real administrative privileges.

Provide safe demo reset.

# 23. SEEDED DEMO ENVIRONMENT

Create realistic synthetic seed data.

Include:
- Chefs.
- Caterers.
- Multiple cuisines.
- Food listings.
- Menu variants.
- Ingredients.
- Customers.
- Preorder schedules.
- Catering packages.
- Inquiries.
- Quotations.
- Bookings.
- Order histories.
- Compliance examples.
- AI conversations.
- Analytics records.
- Notifications.

Seed data must support actual interactions.

Clearly label synthetic records and simulated operations.

Isolate demo data from production.

Provide reset and repeatable seeding mechanisms.

# 24. PUBLIC DOCUMENTATION AND GOVERNANCE

Create detailed, accurate public documentation.

### /prompt

Display the exact submitted master prompt.

### /docs

Include:
- Product guide.
- User guide.
- Setup instructions.
- Environment configuration.
- Development instructions.
- Operations guide.

### /presentation

Professional presentation covering:
- Problem.
- Solution.
- Target users.
- Product workflows.
- AI architecture.
- Differentiation.
- Expected impact.

### /pitchdeck

Investor-style presentation covering:
- Problem.
- Solution.
- Business model.
- Target users.
- Differentiation.
- Go-to-market.
- Roadmap.

Clearly label assumptions.

Never invent market statistics.

### /architecture

Include:
- System diagrams.
- Components.
- Agent workflows.
- Database architecture.
- API architecture.
- Deployment architecture.

### /data

Include:
- Data dictionary.
- Ownership.
- Retention.
- Synthetic data.
- Data governance.

### /security

Include:
- Authentication.
- Authorization.
- RLS.
- AI data handling.
- Secret management.
- Security controls.
- Incident response.

### /audit

Include:
- Audit event catalogue.
- Security evidence.
- Actual demo/test evidence.
- Known limitations.
- Deployment verification.

Documentation must reflect actual implementation, not intended or fictional functionality.

# 25. CLAUDE AGENT DEVELOPMENT PROTOCOL

This application will be built using Claude Agent inside VS Code.

Act as a persistent, autonomous engineering team operating directly inside the existing repository.

### Repository inspection

Before coding:
- Inspect the repository.
- Inspect package.json.
- Inspect existing dependencies.
- Inspect configuration.
- Inspect existing routes.
- Inspect existing components.
- Inspect database configuration.
- Identify incomplete or conflicting implementations.

Never overwrite existing working functionality without understanding it.

### Project management files

Create and maintain:

CLAUDE.md  
IMPLEMENTATION_PLAN.md  
TASKS.md  
ARCHITECTURE.md  
CHANGELOG.md  
KNOWN_LIMITATIONS.md

CLAUDE.md must contain persistent project-specific engineering instructions.

Maintain accurate task statuses.

### Engineering standards

- TypeScript strict mode.
- Modular architecture.
- Reusable components.
- Clear naming conventions.
- Minimal unnecessary dependencies.
- No unnecessary any types.
- Validated inputs.
- Secure server-side operations.
- Clean separation of concerns.
- Documented architectural decisions.

### Development rules

- Make sensible decisions independently.
- Avoid unnecessary clarification requests.
- Ask before destructive operations.
- Never overwrite unrelated user changes.
- Use Git checkpoints at stable milestones.
- Never commit secrets.
- Never expose service-role keys.
- Never replace real functionality with decorative mock interactions.
- Do not report success before verification.

# 26. PHASE-BY-PHASE IMPLEMENTATION EXECUTION

Follow the phases in order.

Do not attempt to generate the entire application in one uncontrolled code-generation operation.

## PHASE 1 — FOUNDATION AND VISUAL IDENTITY

Deliver:
- Next.js project foundation.
- TypeScript configuration.
- Tailwind setup.
- shadcn/ui.
- Design tokens.
- Fonts.
- Brand assets.
- Responsive layout.
- Public navigation.
- Animation foundation.
- Homepage.
- Three.js integration.
- GSAP integration.
- Motion integration.
- Lenis integration where appropriate.
- Supabase project integration.
- Initial database migrations.
- Authentication foundation.
- Role architecture.

Verify the homepage visually and functionally before proceeding.

## PHASE 2 — MARKETPLACE

Deliver:
- Discover.
- Search.
- Filters.
- Chef listings.
- Chef storefronts.
- Food details.
- Menu categories.
- Wishlist.
- Favorites.
- Cart.
- Checkout.
- Ordering.
- Preorders.

Verify actual database persistence and order workflows.

## PHASE 3 — BUSINESS OPERATIONS

Deliver:
- Chef dashboard.
- Caterer dashboard.
- Menu CRUD.
- Availability.
- Inventory.
- Capacity management.
- Catering inquiries.
- Quotations.
- Bookings.
- Pricing calculator.
- Compliance workflows.
- Delivery simulation.

Verify authorization and role isolation.

## PHASE 4 — AI ECOSYSTEM

Deliver:
- Central orchestrator.
- Seven specialized agents.
- Gemini integration.
- Deterministic fallback.
- MCP integration where useful.
- Permission-aware knowledge retrieval.
- Memory.
- Zod validation.
- AI execution history.
- Human approval.
- AI Marketing Studio.

Verify AI functionality with and without an AI API key.

## PHASE 5 — GOVERNANCE AND AUTOMATION

Deliver:
- Admin dashboard.
- User management.
- Listing moderation.
- Document review.
- Reports.
- Analytics.
- Audit logs.
- Notifications.
- Automation.
- Dispute workflows.
- Permission management.

Verify security-sensitive actions.

## PHASE 6 — DEMO AND DOCUMENTATION

Deliver:
- Synthetic seed data.
- Demo customer.
- Demo chef.
- Demo caterer.
- Sanitized admin demo.
- Demo reset.
- Public competition routes.
- Documentation.
- Architecture diagrams.
- Presentation.
- Pitch deck.
- Governance evidence.

Verify public access and ensure private data is not exposed.

## PHASE 7 — QA AND DEPLOYMENT

Deliver:
- Full type checking.
- Linting.
- Unit testing.
- Integration testing.
- Playwright testing.
- Mobile responsiveness checks.
- Animation performance checks.
- Security verification.
- Production build.
- Deployment configuration.
- Actual deployment where credentials and quotas permit.

Fix critical defects before declaring completion.

If a phase reveals architectural problems, correct them before expanding the system.

# 27. TESTING AND QUALITY ASSURANCE

Use Vitest and Playwright.

Test:

### Authentication
- Registration.
- Login.
- Logout.
- Password reset.
- Role permissions.

### Security
- Unauthorized access.
- Tenant isolation.
- RLS.
- Protected admin routes.
- Sensitive operations.

### Marketplace
- Search.
- Filters.
- Food details.
- Favorites.
- Cart.
- Checkout.

### Business operations
- Chef onboarding.
- Menu CRUD.
- Inventory.
- Availability.
- Preorders.
- Order lifecycle.
- Catering lifecycle.
- Pricing calculations.
- Compliance workflows.

### AI
- Agent routing.
- Structured output.
- Permission validation.
- Missing API key.
- Rate limits.
- Timeouts.
- Invalid model responses.
- Fallback.
- Memory isolation.
- Human approval.

### Automation
- Scheduled execution.
- Duplicate prevention.
- Failure handling.
- Bounded retries.
- Manual override.

### UI
- Public routes.
- Responsive navigation.
- Mobile layouts.
- Reduced-motion behavior.
- Accessibility.
- Loading states.
- Empty states.
- Error states.

### Performance
- Page responsiveness.
- Image optimization.
- 3D loading.
- Animation performance.
- Bundle size.
- Core Web Vitals.

Never claim tests passed unless actually executed.

Record test results and failures accurately.

# 28. PERFORMANCE, RELIABILITY AND PRODUCTION READINESS

Optimize:
- Next.js rendering.
- Server/client component boundaries.
- Database queries.
- Pagination.
- Image delivery.
- Dynamic imports.
- Caching.
- Cache invalidation.
- API response times.
- React rendering.
- Animation workloads.

Implement:
- Error boundaries.
- Safe error responses.
- Logging.
- Health checks where supported.
- Migration procedures.
- Backup and recovery documentation.
- Rate limiting.
- Job execution monitoring.
- Operational failure handling.

Do not sacrifice accessibility or functionality for visual effects.

# 29. FINAL ACCEPTANCE CRITERIA

KhaiKhai AI is considered complete only when the following are genuinely implemented and verified:

1. Distinctive KhaiKhai brand identity.
2. Premium cinematic public experience.
3. Functional customer marketplace.
4. Functional chef experience.
5. Functional caterer experience.
6. Protected administrative experience.
7. End-to-end ordering.
8. Scheduled preorders.
9. Catering quotations and bookings.
10. Pricing and inventory management.
11. Compliance guidance workflows.
12. AI orchestration.
13. Seven specialized AI agents.
14. Permission-aware memory.
15. MCP-compatible integration where implemented.
16. Human approval controls.
17. Workflow automation.
18. Analytics.
19. Secure PostgreSQL persistence.
20. Supabase RLS and tenant isolation.
21. Internationalization.
22. Responsive accessibility.
23. Public demo environments.
24. Complete public documentation.
25. Audit trail.
26. Automated tests.
27. Performance optimization.
28. Actual deployment verification where possible.

# 30. FINAL HANDOFF REPORT

At completion, provide a detailed, truthful report containing:

### Product
- Live application URL.
- GitHub repository URL.
- Builder URL if available.
- Public demo URLs.

### Features
- Implemented marketplace features.
- Customer workflows.
- Chef workflows.
- Caterer workflows.
- Administrative workflows.

### AI
- Implemented agents.
- Orchestrator status.
- Memory status.
- MCP status.
- Automation status.
- AI fallback status.

### Database and security
- Implemented tables.
- Migrations.
- RLS status.
- Tenant isolation verification.
- Audit implementation.
- Known security limitations.

### Design
- Animation technologies implemented.
- 3D experience.
- Responsive status.
- Accessibility verification.
- Performance observations.

### QA
- Tests actually executed.
- Passed tests.
- Failed tests.
- Known defects.

### Deployment
- Actual deployment status.
- Hosting configuration.
- Environment requirements.
- Free-tier limitations.

### Remaining work
- Incomplete features.
- Missing credentials.
- Unavailable external integrations.
- Known limitations.
- Recommended next steps.

Never fabricate URLs, test results, deployment success, integrations or certifications.

---

# 31. MOST IMPORTANT EXECUTION INSTRUCTION

START BUILDING THE COMPLETE KHAIKHAI AI APPLICATION NOW.

Do not stop after producing an architecture plan.

First inspect the existing repository and establish the development foundation.

Then execute the seven implementation phases sequentially.

At the end of each phase:
- Summarize what was implemented.
- Identify the files and modules changed.
- Run relevant tests.
- Fix critical errors.
- Update TASKS.md.
- Update documentation.
- Identify blockers honestly.

Continue automatically to the next phase when the current phase meets its verification requirements.

Make reasonable implementation decisions without unnecessary user interruptions.

Preserve existing user work.

Use real database operations and functional workflows.

Keep the product operational without an AI API key.

Prioritize security, reliability, usability and maintainability.

Create a genuinely beautiful, cinematic and memorable food-tech experience, but never compromise real functionality for visual decoration.

The finished product must demonstrate the combined power of:

**Exceptional Design + Full-Stack Engineering + Responsible AI + Business Intelligence + Real-World Usability.**

Build it as a product that could genuinely serve customers, empower home chefs and scale internationally.

# KHAIKHAI AI (খাইখাই AI)

**খেতে ভালোবাসি!**

*A Taste of Home, Everywhere.*

**NOW INSPECT THE REPOSITORY AND BEGIN PHASE 1.**
