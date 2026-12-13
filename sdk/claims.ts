/**
 * Tri-State Governance Claim Phrasing Authority
 *
 * Adapted from Prompt Forge's receipt claim contract.
 *
 * Design principle:
 * Every governance claim is explicitly `measured_true`, `measured_false`, or `unmeasured`.
 * "Unmeasured" must never render as `0` (which implies a measured failure) and must never
 * silently default to `true` (which creates a vacuous pass).
 */

import { CLAIM_KEYS, type Claim, type ClaimKey, type ClaimState } from './types'

export const CLAIM_LABELS: Record<ClaimKey, string> = {
  governed: 'Governed',
  witnessed: 'Witnessed',
  sealed: 'Sealed',
  lineageRecorded: 'Lineage recorded',
  scoreVerified: 'Score verified',
  promoted: 'Promoted',
  approved: 'Approved',
}

const SENTENCES: Record<ClaimKey, Record<ClaimState, (n: number | null) => string>> = {
  governed: {
    measured_true: () => 'A governance stage ran for this request.',
    measured_false: () => 'The governance pipeline did NOT run on this request.',
    unmeasured: () => 'Whether governance ran was not recorded for this run.',
  },
  witnessed: {
    measured_true: (n) =>
      n === 1
        ? 'Verified by 1 independent witness during process governance.'
        : `Verified by ${n} independent witnesses during process governance.`,
    measured_false: () => 'No witness verified this output.',
    unmeasured: () => 'Witness count not recorded for this run — this is not a claim that none ran.',
  },
  sealed: {
    measured_true: (n) => (n === 1 ? 'One cryptographic seal was recorded.' : `${n} cryptographic seals were recorded.`),
    measured_false: () => 'No cryptographic seal was recorded for this run.',
    unmeasured: () => 'Seal state not recorded for this run.',
  },
  lineageRecorded: {
    measured_true: (n) => `Full lineage recorded — ${n} governance events, each traceable.`,
    measured_false: () => 'No lineage recorded for this run.',
    unmeasured: () => 'Lineage not recorded for this run — this is not a claim that none exists.',
  },
  scoreVerified: {
    measured_true: () => 'Composite score verified by the governance control plane.',
    measured_false: () => 'Score was not produced by governance — treat any shown score as a diagnostic heuristic.',
    unmeasured: () => 'Governance score not recorded for this run.',
  },
  promoted: {
    measured_true: () => 'The governance gate reported promotion eligibility.',
    measured_false: () => 'Not promoted.',
    unmeasured: () => 'Promotion state not recorded for this run.',
  },
  approved: {
    measured_true: () => 'Approved for release.',
    measured_false: () => 'Not approved for release.',
    unmeasured: () => 'Approval state not recorded for this run.',
  },
}

/** Render a single claim to its canonical auditable sentence. */
export function claimSentence(key: ClaimKey, claim: Claim): string {
  return SENTENCES[key][claim.state](claim.count)
}

/** Render a countable claim for compact stat tiles; returns an em-dash when unmeasured. */
export function claimCountDisplay(claim: Claim): string {
  return claim.state === 'unmeasured' || claim.count === null ? '—' : String(claim.count)
}

/** True when at least one claim on a Proof Pack is unmeasured. */
export function hasUnmeasuredClaims(claims: Record<ClaimKey, Claim>): boolean {
  return CLAIM_KEYS.some((k) => claims[k].state === 'unmeasured')
}

export const UNMEASURED_CAVEAT =
  'Some governance measures were not recorded for this run. Unrecorded is not the same as zero, and not the same as a pass.'
