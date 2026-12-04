"""
Hand-authored additions layered on top of the Dataverse-built cards.json.

build_data.py rebuilds cards.json from the Dataverse exports, which would wipe
anything edited directly in the JSON. Content that lives only in this repo
(cards and links for standalone pages like /u-drape-sternotomy/) goes here
instead, and build_data.py applies it as its last step.

Codes use an "X" prefix (SX…, RCX…, RX…) so they never collide with
Dataverse-issued codes. apply_overlay() is idempotent.

Run on the existing cards.json without a full rebuild:
    python3 scripts/overlay.py
"""
import json
import os

RED = 'style="color:#6B0000"'
GUIDE = "u-drape-sternotomy/"  # relative to the hub root (index.html)


def guide_button(text="Open the illustrated U-drape guide"):
    return (f'<p><a href="{GUIDE}" target="_blank" rel="noopener"><strong>{text} &rarr;</strong></a></p>')


WALK = "bedside-resternotomy/"


def walk_button(text="Open the interactive bedside resternotomy walkthrough"):
    return f'<p><a href="{WALK}" target="_blank" rel="noopener"><strong>{text} &rarr;</strong></a></p>'


U_DRAPE_CARD = {
    "slug": "u_drape_bedside_sternotomy_protocol",
    "title": "U-Drape Placement for Bedside Sternotomy",
    "type": "protocol",
    "acuity": "emergent",
    "system": ["Cardiac", "Cross-System"],
    "phase": ["POD 0", "POD 1–3", "POD 4+"],
    "condition": ["emergent sternotomy tamponade", "emergent sternotomy bleeding", "post op cardiac arrest"],
    "procedure": ["all cardiac surgery"],
    "quickAnswer": (
        "Medline orthopedic split drape (REF DYNJP8301). SPLIT END arrow points to the head. "
        "Lay the folded pack with its left edge on the sternal incision, top edge at the notch, so the first unfold "
        "lands centered. Unfold side to side (UNFOLD ⇦ ⇨), then toward the feet (UNFOLD ⇩). "
        "Peel the liners, open the split tails toward the head, and seal the U from notch to xiphoid. "
        "Prep with povidone-iodine only (SCU 10-214): no CHG/alcohol sticks, whose vapor is fuel under the drape."
    ),
    "quickAnswerHtml": (
        "<blockquote><p>Medline orthopedic split drape (REF DYNJP8301). "
        f"<strong {RED}>SPLIT END arrow points to the head.</strong> "
        f"Lay the folded pack with its <strong {RED}>left edge on the sternal incision</strong>, top edge at the notch, "
        "so the first unfold lands centered. Unfold side to side (UNFOLD ⇦ ⇨), then toward the feet (UNFOLD ⇩). "
        "Peel the liners, open the split tails toward the head, and seal the U from notch to xiphoid. "
        f"<strong {RED}>Prep with povidone-iodine only</strong> (SCU 10-214): no CHG/alcohol sticks, whose vapor is fuel under the drape.</p></blockquote>"
        + guide_button()
    ),
    "keywords": [
        "U drape", "U-drape", "split drape", "orthopedic split drape", "DYNJP8301", "Medline drape",
        "sterile drape", "draping", "resternotomy drape", "open chest drape", "sterile field",
        "emergent resternotomy", "open-chest code", "CALS", "chest prep",
    ],
    "version": "1.0",
    "lastReviewed": "2026-10-22",
    "reviewer": "Scott Brickner, MSN, RN, CCRN",
    "sourcePrecedence": "SCU 10-214 Emergent Sternotomy and Resuscitation of the Post-Op Cardiac Surgery Patient → surgeon direction → Medline DYNJP8301 package labeling",
    "sections": [
        {
            "secCode": "SX0001", "heading": "1. Snapshot / What It Is", "level": 2, "sortOrder": 1, "collapsible": False,
            "bodyHtml": (
                "<p>The U (split) drape builds the sterile field for an emergent bedside resternotomy. Its 6″ × 40″ split "
                "frames the sternum from notch to xiphoid and covers the rest of the patient, arm to arm and down to the feet.</p>"
                "<ul><li><strong>Product:</strong> Medline orthopedic split drape, REF DYNJP8301 — 77″ × 108″, "
                "AAMI PB70 Level 4, EO sterile, single use, not made with natural rubber latex.</li>"
                "<li><strong>Who:</strong> a gowned, gloved team member places it; the circulating RN opens the pack and preps the skin per policy.</li>"
                "<li><strong>Follow the print:</strong> the drape is labeled SPLIT END, UNFOLD ⇦ ⇨ and UNFOLD ⇩ in the order you use them.</li></ul>"
                + guide_button() + walk_button("Practice the whole sequence in the walkthrough")
            ),
        },
        {
            "secCode": "SX0002", "heading": "2. Before the Drape", "level": 2, "sortOrder": 2, "collapsible": False,
            "bodyHtml": (
                "<ul><li>Gown and dressings off; expose neck to umbilicus and side to side.</li>"
                "<li>Move ECG electrodes off the sternum; keep defib pads and pacing wires connected.</li>"
                f"<li>Skin prep with <strong {RED}>povidone-iodine only</strong>, scrubbed over the incision and wide across the chest (SCU 10-214).</li>"
                "<li>No CHG/alcohol prep sticks: their vapor is fuel under the drape. Blot any pooling at the sides or under the shoulders.</li>"
                "<li>Coordinate with the compressor and surgeon; prep and drape around CPR unless told to pause.</li></ul>"
            ),
        },
        {
            "secCode": "SX0003", "heading": "3. Steps", "level": 2, "sortOrder": 3, "collapsible": False,
            "bodyHtml": (
                "<ol>"
                "<li><strong>Check the pack.</strong> REF DYNJP8301; intact, dry, in date.</li>"
                "<li><strong>Find the split end.</strong> The SPLIT END arrow points to the patient's head.</li>"
                f"<li><strong>Line the edge up with the incision.</strong> Folded pack's <strong {RED}>left edge on the sternal incision</strong>, top edge at the notch. The pack is folded off-center on purpose.</li>"
                "<li><strong>Unfold side to side.</strong> First unfold crosses the incision and lands centered as three panels; open the UNFOLD ⇦ ⇨ panels toward the arms.</li>"
                "<li><strong>Unfold toward the feet.</strong> Follow UNFOLD ⇩ over the abdomen and legs. Anything below the bed edge is no longer sterile.</li>"
                "<li><strong>Find the U and its tape.</strong> White printed liners cover the adhesive on both tails and the base of the U. White tabs lower down are cord holders.</li>"
                "<li><strong>Peel and open the split.</strong> Peel the liners, open the tails toward the head on each side of the sternum, press adhesive to dry skin from the base upward.</li>"
                "<li><strong>Check the window.</strong> U frames notch to xiphoid, edges sealed, ETT and lines outside the field. Call out “draped.”</li>"
                "</ol>" + guide_button("See every step illustrated")
            ),
        },
        {
            "secCode": "SX0004", "heading": "4. Pitfalls & Pearls", "level": 2, "sortOrder": 4, "collapsible": False,
            "bodyHtml": (
                "<ul><li><strong>Upside down:</strong> the U ends up over the abdomen. Check the SPLIT END arrow before the drape touches skin.</li>"
                "<li><strong>Off center:</strong> one edge of the window sits on the sternum. Set the pack's left edge on the incision, not the middle of the pack; don't slide it after.</li>"
                "<li><strong>Peeled too early:</strong> tape grabs the wrong spot. Peel only once the U is lined up.</li>"
                "<li><strong>Reaching across:</strong> hands and sleeves stay above the field. Walk around instead.</li>"
                f"<li><strong {RED}>Fire risk:</strong> cautery, defibrillation and 100% oxygen meet under the drape. Keck preps with povidone-iodine only so there is no alcohol vapor for them to ignite. The package carries a flammability caution.</li></ul>"
            ),
        },
    ],
    "references": [
        {"refCode": "RX0001", "type": "policy",
         "citation": "Keck Hospital of USC / USC Norris Cancer Hospital. (2023). *Emergent sternotomy and resuscitation of the post-op cardiac surgery patient* (Policy SCU 10-214; reviewed 10/10/2023) [Operating policy].", "sortOrder": 0},
        {"refCode": "RX0002", "type": "guideline",
         "citation": "Medline Industries, LP. (2025). *Orthopedic split drape with 6\" × 40\" split (REF DYNJP8301)* [Package labeling].", "sortOrder": 1},
    ],
    "related": [
        {"relCode": "RCX0001", "targetSlug": "bedside_sternotomy_scenario", "category": "Scenario"},
        {"relCode": "RCX0002", "targetSlug": "postop_bleeding_scenario", "category": "Scenario"},
        {"relCode": "RCX0003", "targetSlug": "tamponade_late_scenario", "category": "Scenario"},
    ],
}

# Sections spliced into existing Dataverse cards: (target slug, insert after secCode, section)
INJECT_SECTIONS = [
    ("bedside_sternotomy_scenario", "S00405", {
        "secCode": "SX0103", "heading": "Interactive walkthrough", "level": 3, "sortOrder": 2.5, "collapsible": False,
        "bodyHtml": (
            "<p>Six presentations, from VF to a stapled open chest losing ground, with the calls SCU 10-214 expects. "
            "Then roles, prep and drape, Bovie, fire prevention, instruments, internal defib and charting.</p>"
            + walk_button()
        ),
    }),
    ("bedside_sternotomy_scenario", "S00420", {
        "secCode": "SX0101", "heading": "7.1a Draping with the U-drape", "level": 3, "sortOrder": 17.5, "collapsible": True,
        "bodyHtml": (
            "<p>The cart's sterile drape is the Medline orthopedic split drape (REF DYNJP8301). "
            f"<strong {RED}>SPLIT END arrow to the head; folded pack's left edge on the sternal incision</strong> so the first unfold lands centered. "
            "Unfold ⇦ ⇨, then ⇩, peel the liners and seal the U from notch to xiphoid. Prep with povidone-iodine only.</p>"
            + guide_button()
        ),
    }),
    ("postop_bleeding_scenario", "S02206", {
        "secCode": "SX0102", "heading": "6A. If it becomes a bedside resternotomy", "level": 3, "sortOrder": 9.5, "collapsible": False,
        "bodyHtml": (
            "<p>Meeting re-exploration criteria with instability can turn this into an open-chest code at the bedside. "
            "See the <a href=\"#/card/bedside_sternotomy_scenario\">Emergent Bedside Sternotomy</a> card for the full response, and the "
            "<a href=\"#/card/u_drape_bedside_sternotomy_protocol\">U-Drape Placement</a> card for setting up the sterile field.</p>"
            + guide_button()
        ),
    }),
]

INJECT_RELATED = [
    ("bedside_sternotomy_scenario", {"relCode": "RCX0101", "targetSlug": "u_drape_bedside_sternotomy_protocol", "category": "Protocol"}),
    ("postop_bleeding_scenario", {"relCode": "RCX0102", "targetSlug": "u_drape_bedside_sternotomy_protocol", "category": "Protocol"}),
]



# --- Text corrections to Dataverse-built cards --------------------------------
# (slug, secCode or field name, old, new). Idempotent: skipped when `new` is
# already present; warns if `old` is missing (Dataverse text changed upstream).
#
# Dec 2026 — NTG "graft protection": scoped to RADIAL-ARTERY grafts. The radial
# is the spasm-prone conduit (Shapira 2000 RCT used 24 h IV NTG vs diltiazem in
# radial patients; RADIAL pooled analysis 2019 supports oral CCB after). LIMA can
# spasm but there is no outcome evidence for routine post-op NTG infusion in
# LIMA-only / LIMA + SVG cases; SVGs don't need antispasmodic infusion.
TEXT_PATCHES = [
    ("hemodynamic_goals_protocol", "S01327",
     f'<strong {RED}>NTG 5–20 μg/min × 24 h</strong> for graft protection.',
     f'<strong {RED}>Radial-artery graft: NTG 5–20 μg/min × ~24 h</strong> for spasm prophylaxis (or diltiazem, per surgeon). LIMA/SVG only: no routine graft-protection NTG; NTG only for BP/ischemia per order.'),
    ("hemodynamic_goals_protocol", "S01327",
     'Prevent graft spasm; protect distal anastomoses.',
     'Radial artery is the most spasm-prone conduit; protect distal anastomoses.'),
    ("hemodynamic_goals_protocol", "S01327",
     'Incomplete revascularization is common; graft protection still applies.',
     'Incomplete revascularization is common; radial-graft spasm prophylaxis still applies if a radial was used.'),
    ("hemodynamic_goals_protocol", "S01329",
     'Venodilation &gt; arterial; graft-protective</td>',
     'Venodilation &gt; arterial; arterial-conduit antispasmodic (radial)</td>'),
    ("hemodynamic_goals_protocol", "S01329",
     'Post-CABG routine × 24 h; selective hypertension control',
     'Post-CABG × ~24 h when a radial-artery graft is used; selective hypertension control'),
    ("hemodynamic_goals_protocol", "S01333",
     'The new vein graft is vulnerable to spasm in the first 24 h post-op. NTG infusion (5–20 μg/min) is graft-protective and given routinely.',
     f'The <strong {RED}>radial-artery graft</strong> is the conduit most prone to spasm in the first 24 h post-op (muscular wall, strong vasoconstrictor response). When a radial is used, a low-dose NTG infusion (5–20 μg/min × ~24 h) is the usual spasm prophylaxis (some surgeons use diltiazem instead), followed by an oral calcium-channel blocker (± nitrate) after discharge. <strong {RED}>LIMA:</strong> can spasm (mostly the distal segment, usually intra-op) and NTG does increase IMA flow, but there is no outcome evidence that a routine post-op NTG infusion is needed for a LIMA-only or LIMA + SVG case; spasm is handled intra-op (topical vasodilators) and, if suspected post-op (new ischemia), treated as an emergency. <strong {RED}>SVG:</strong> vein grafts do not need antispasmodic infusion. Always check which conduits were used before assuming the NTG is "for grafts."'),
    ("hemodynamic_goals_protocol", "S01335",
     'produce predominantly preload reduction and graft-protective effect via reducing graft spasm and afterload.',
     f'produce predominantly preload reduction plus arterial-conduit vasodilation — the basis for its use as <strong {RED}>radial-artery graft</strong> spasm prophylaxis.'),
    ("hemodynamic_goals_protocol", "S01335",
     'which is why NTG post-CABG is time-limited (typically 24 h).',
     'which is why radial-graft NTG is time-limited (typically ~24 h) before transition to an oral calcium-channel blocker.'),
    ("hemodynamic_goals_protocol", "S01335",
     'non-dihydropyridine CCB agonist produces',
     'dihydropyridine calcium-channel blocker; produces'),
    ("hemodynamic_goals_protocol", "S01337",
     'NTG × 24 h post-CABG is under-discontinued.</strong> Chart the order; most stop at 24 h. NTG running on POD 2 is usually leftover by mistake.',
     'Radial-graft NTG × 24 h is under-discontinued.</strong> Chart the order; most stop at ~24 h. NTG still running on POD 2 is usually leftover by mistake. And if there is no radial graft, ask what the NTG is for (BP? ischemia?) rather than assuming "graft protection."'),
    ("cabg_surgery_deep", "quickAnswer",
     'Low-dose NTG × 24 h protects grafts;',
     'Low-dose NTG × ~24 h if a radial-artery graft was used (spasm prophylaxis);'),
    ("cabg_surgery_deep", "quickAnswerHtml",
     'Low-dose NTG × 24 h protects grafts;',
     'Low-dose NTG × ~24 h if a radial-artery graft was used (spasm prophylaxis);'),
    ("cabg_surgery_deep", "S00489",
     f'<strong {RED}>Low-dose NTG running × 24 h for graft protection</strong> (prevents radial/SVG spasm, protects grafts)',
     f'<strong {RED}>Radial-artery graft: low-dose NTG running × ~24 h</strong> for spasm prophylaxis (LIMA/SVG-only cases do not routinely need it)'),
    ("cabg_surgery_deep", "S00492",
     f'<strong {RED}>NTG for graft protection</strong></td> <td style="border:1px solid #E0DDD7;padding:6px 8px;vertical-align:top">Low-dose NTG (0.5–1 mcg/kg/min) running × 24 h to prevent radial/SVG spasm',
     f'<strong {RED}>NTG for radial-graft protection</strong></td> <td style="border:1px solid #E0DDD7;padding:6px 8px;vertical-align:top">If a radial-artery graft was used: low-dose NTG running × ~24 h to prevent radial spasm. Not routine for LIMA/SVG-only'),
    ("hypertension_postop_scenario", "S01476",
     'NTG provides afterload reduction + graft protection; synergistic drop likely',
     'NTG provides afterload/preload reduction (+ radial-graft spasm prophylaxis if a radial was used); synergistic drop likely'),
    ("hypertension_postop_scenario", "S01480",
     'already running for graft protection;',
     'if already running (e.g., radial-graft spasm prophylaxis with concomitant CABG);'),
    ("maze_surgery_lighter", "S01744",
     '(NTG ×24 h for graft protection,',
     '(NTG ×24 h if a radial-artery graft was used,'),
]

INJECT_REFERENCES = [
    ("hemodynamic_goals_protocol", {"refCode": "RX0101", "type": "research",
     "citation": "Shapira, O. M., Alkon, J. D., Macron, D. S. F., et al. (2000). Nitroglycerin is preferable to diltiazem for prevention of coronary bypass conduit spasm. *Annals of Thoracic Surgery, 70*(3), 883–888. https://doi.org/10.1016/S0003-4975(00)01588-5"}),
    ("hemodynamic_goals_protocol", {"refCode": "RX0102", "type": "research",
     "citation": "Gaudino, M., Benedetto, U., Fremes, S. E., et al. (2019). Effect of calcium-channel blocker therapy on radial artery grafts after coronary bypass surgery. *Journal of the American College of Cardiology, 73*(18), 2299–2306. https://doi.org/10.1016/j.jacc.2019.02.054"}),
    ("hemodynamic_goals_protocol", {"refCode": "RX0103", "type": "research",
     "citation": "Hu, Y., Yang, X., Zhang, L., et al. (2018). Perioperative diltiazem or nitroglycerin in on-pump coronary artery bypass: A systematic review and network meta-analysis. *PLoS ONE, 13*(8), e0203315. https://doi.org/10.1371/journal.pone.0203315"}),
]


def apply_text_patches(by_slug):
    n = 0
    for slug, where, old, new in TEXT_PATCHES:
        card = by_slug.get(slug)
        if not card:
            print(f"overlay: card {slug} not found, skipped text patch"); continue
        if where.startswith("S"):
            holder = next((s for s in card["sections"] if s["secCode"] == where), None)
            key = "bodyHtml"
        else:
            holder, key = card, where
        if holder is None:
            print(f"overlay: {slug} section {where} not found, skipped"); continue
        text = holder.get(key) or ""
        if new in text:
            continue
        if old not in text:
            print(f"overlay: WARNING {slug}/{where}: target text not found (upstream changed?)"); continue
        holder[key] = text.replace(old, new, 1); n += 1
    for slug, ref in INJECT_REFERENCES:
        card = by_slug.get(slug)
        if not card:
            continue
        refs = [r for r in card.get("references", []) if r["refCode"] != ref["refCode"]]
        so = max((r.get("sortOrder", 0) for r in refs), default=-1) + 1
        card["references"] = refs + [dict(ref, sortOrder=so)]
    return n


def apply_overlay(out):
    cards = out["cards"]
    by_slug = {c["slug"]: c for c in cards}

    if U_DRAPE_CARD["slug"] in by_slug:
        cards[cards.index(by_slug[U_DRAPE_CARD["slug"]])] = U_DRAPE_CARD
    else:
        cards.append(U_DRAPE_CARD)
    by_slug[U_DRAPE_CARD["slug"]] = U_DRAPE_CARD

    for slug, after, sec in INJECT_SECTIONS:
        card = by_slug.get(slug)
        if not card:
            print(f"overlay: card {slug} not found, skipped section {sec['secCode']}")
            continue
        card["sections"] = [s for s in card["sections"] if s["secCode"] != sec["secCode"]]
        idx = next((i for i, s in enumerate(card["sections"]) if s["secCode"] == after), len(card["sections"]) - 1)
        card["sections"].insert(idx + 1, sec)

    for slug, rel in INJECT_RELATED:
        card = by_slug.get(slug)
        if not card:
            print(f"overlay: card {slug} not found, skipped related {rel['relCode']}")
            continue
        card["related"] = [r for r in card["related"] if r["relCode"] != rel["relCode"]] + [rel]

    patched = apply_text_patches(by_slug)

    print(f"overlay: applied ({patched} text patches, {len(INJECT_SECTIONS)} sections, {len(INJECT_RELATED)} related links, 1 card)")
    return out


if __name__ == "__main__":
    path = os.path.join(os.path.dirname(__file__), "..", "data", "cards.json")
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    apply_overlay(data)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=None, separators=(",", ":"))
