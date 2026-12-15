> **Current activation status — November 6, 2026:** The owner has now explicitly approved all three candid replacements. Networking (Product School), Education (Hillary Ungson), and Arts (MinnetristaMKT) are active locally alongside the previously approved four photos in both regular and demo views. Earlier pending statements below are retained as review history. Public attribution, license links and the CC BY-SA arts image are available at `/image-credits`. No deployment has occurred.

# No AI-generated photography

Every platform-approved photograph must originate from a human operating a real photographic device. Synthetic photographs and generative additions/replacements of people, objects or scenery are prohibited. Normal crop, orientation, resize and compression are permitted. A stock-site listing, EXIF, visual inspection, capture-date field or detector score alone is insufficient evidence. Free licensing and photographic authenticity are separate reviews.

## Approval workflow

1. Obtain the original source and named photographer, free website/commercial-use license and restrictions. Prefer direct photographer capture/editing statements, a traceable original/reportage series, or original capture evidence corroborated independently. Establish that the selected original and any transformations did not introduce generative content. Do not contact anyone or transmit images automatically.
2. Record filename, usage, photographer, source URL, license/attribution, positive evidence, AI disclosures, editing history, review date, reviewer and explicit human approval in `src/lib/image-registry.ts`. Include evidence URLs and the human approver's decision/reference. Never auto-approve a candidate, including when it looks authentic.
3. Until both provenance and human review pass, keep `active: false`, `status: uncertain`, `humanApproval: pending`. Use the code-authored geometric SVG category placeholder. An explicit AI disclosure warrants rejection as synthetic; uncertainty is not proof of AI generation.
4. For a human-approved photograph use status `verified-human-captured`, generativeHistory `no-generative-editing-verified`, humanApproval `approved`, pin the exact SHA-256, store locally, then select it through the registry. Remove/retire the previous category entry from active defaults. New/changed graphics also require registry records and pinned hashes, but cannot embed photographic content.
5. Run `npm run check:images`, tests, TypeScript and build. Review actual crops/responsive views. Only the repository owner/human reviewer can grant photographic approval; coding agents must not invent it.

The validator runs automatically before tests and production builds. It rejects unregistered public image assets, uncertain/pending stock photos, checksum changes, missing approved assets and SVG embedded image content. It checks raster magic as well as extensions. This is a provenance bookkeeping/integrity check, not an AI detector or a proof that a dishonest registry entry is true. Source/code review remains necessary for new CSS, external URLs and new rendering components.

## Audit results — November 6, 2026

All seven former defaults were reviewed at their original pages. Names, URLs, historical local hashes and individual supporting evidence are in the registry. No explicit AI disclosure was found on those original pages. Camera details and older publication/capture dates provide supporting evidence for some, but a sufficiently corroborated capture/non-generative editing history was not established in this audit. All seven are conservatively classified **uncertain**, retired from served public assets and replaced with distinct non-photographic SVG category placeholders. This does not assert that any of the seven was AI-generated.

- Volunteering: cleanup.webp — Thirdman — Pexels 7656742. Source reports 2021 publication/capture and Canon camera.
- Community Events: festival.webp — Robert Bye — Unsplash 4hcpIbqQM8c. Source reports London Fields, 2016 publication and iPhone SE.
- Networking: networking.webp — Vitaly Gariev — Pexels 36765721. No camera/capture detail found; user flagged appearance. Immediately removed; not used as fallback.
- Education: education.webp — RDNE Stock project — Pexels 5756667. Source reports 2020 publication/capture and Canon camera.
- Sports: sports.webp — cottonbro studio — Pexels 5274803. Source reports 2020 publication/capture and Sony camera.
- Arts: arts.webp — Pavel Danilyuk — Pexels 6925324. Source reports 2021 publication, no camera/capture detail found.
- Wellness: wellness.webp — RDNE Stock project — Pexels 8172947. Source reports 2021 publication and Photoshop software; that is not evidence of generative editing by itself.

No stock photograph was retained or approved. No new photographic candidate was approved. The seven new category SVGs, the unavailable SVG and schematic map-background SVG are non-photographic interface artwork, not stock photographs. They contain no embedded raster images. The schematic is retained; Mapbox vector maps and category icons are functional graphics. Existing archived HTML prototypes can contain historical embedded illustrations; they are outside public/app serving, unchanged, and are not approved photography or a source of reusable assets. No other stock/homepage/promotional photograph or image URL was found in the active application source/public inventory.

## Event-specific images and user content

`EventPhoto` prioritizes approved organizer-uploaded covers allowed for the current viewer, then exact display-approved registry assets for legacy event-specific imagery, then the category default or unavailable-image graphic. Arbitrary `image_url` strings remain in existing records and cannot bypass review. Organizers declare the source and affirm rights, human creation or photographic capture, and no generative edits. Human-designed official flyers and authorized event logos may be submitted as event covers. Review authorization to use the artwork or mark, avoid implying endorsement, and apply the same human-capture rule to any photography inside the artwork. The cover workflow records credits for review and does not add public credits; reject submissions with credit obligations the site cannot meet. Admins review that evidence before approving a cover for public or signed-in viewing, or reject it. Keep images with restricted venue or participation details signed-in only. Original bytes are processed transiently and discarded. Only sanitized WebP copies are stored in the private bucket.

Custom profile uploads and Google profile images are **unverified user-provided content**. Existing avatar rendering, files and accounts are preserved. No hosted storage inspection, biometric analysis or avatar authenticity certification was performed. Do not claim that every displayed photograph across the entire website is verified, or that the live production website is AI-free. Existing production still requires a separately approved deployment.

Before enforcing the rule on uploads, implement a disclosed moderation workflow: require rights and no-generative-editing attestations, keep new uploads pending, offer initials while pending, allow authorized reviewers to inspect origin evidence and approve/reject, log decisions, provide reporting/appeal and protect private originals. Google avatars need equivalent consent/review or an explicit initials-only policy. That needs a separately approved backend/product change; this task neither fabricates approval nor alters stored user images.

## Owner-approved activation — November 6, 2026

Following the deeper investigation in PHOTO_SHORTLIST_REVIEW.md, the owner explicitly approved the original Volunteering, Community Events, Sports and Wellness photographs in chat. Those four are active locally in the shared collection. The registry approval status records this evidence-based decision, not a forensic guarantee of every historical edit. Networking, Education and Arts remain pending replacement review; their prior images remain unapproved. All integrity and human-approval gates remain enabled.
