## Design Context

### Users
Compliance analysts (primary) and compliance managers (oversight). Analysts do day-to-day case screening — reviewing OFAC candidates, scoring match candidates, recording findings, and making risk decisions. Managers review analyst decisions, audit trails, and risk labels. Both work primarily inside the 3-column case detail view. Speed, clarity, and auditability are paramount.

### Brand Personality
Precise. Accountable. Clear.

The tool sits at the intersection of legal obligation and investigative judgment. It should feel like a precision instrument — trustworthy, serious, never fussy. Approachable enough that analysts don't dread opening it; authoritative enough that compliance buyers trust it.

### Aesthetic Direction
**Utilitarian precision.** Light mode as primary. Maximum information density with minimal chrome. Every pixel carries meaning; decorative elements earn their place by reinforcing data hierarchy.

Fonts: Oxanium (geometric, slightly technical) for body/UI, JetBrains Mono for data values (scores, IDs, timestamps). Lean into this — monospace for machine-generated data, geometric sans for human-facing labels.

Risk signals must be unmistakable: HIGH = sharp red, MEDIUM = amber, LOW/NONE = muted gray-green. No ambiguity on risk level at a glance.

**Anti-references**: No glassmorphism, no gradient cards, no decorative shadows, no icon-above-heading template cards, no hero metric layout.

**References**: Bloomberg Terminal (density, authority), financial reports (typographic hierarchy, monospace data), OSINT tools (structured evidence display).

### Design Principles
1. **Data forward** — reduce chrome to near-zero; information is the design
2. **Risk signals are unmistakable** — color + typography reinforce severity instantly, every time
3. **Navigation reflects the actual workflow** — Cases list → Case detail → Decisions
4. **Density without overwhelm** — typographic hierarchy over container nesting
5. **Persistent context** — analyst always knows their case, stage, and navigation path

### Navigation
A minimal persistent top nav bar:
- Wordmark (top-left)
- "Cases" link (primary nav)
- "New case" action (top-right)
- Breadcrumb when inside a case: Cases > [Subject Name]

3-column case detail layout (280px left / fluid center / 320px right) is correct — preserve it.
