import type { ReviewWorkspace } from '../domain/models'

// Supervisor USR-003 workspace from the 716e1ca fixture adapter. Decision history is omitted.
export const dashboardWorkspace: ReviewWorkspace = {
  "actor": {
    "id": "USR-003",
    "fullName": "Malini Fernando"
  },
  "estates": [
    {
      "id": "EST-002",
      "name": "Riverbend Tea Estate"
    }
  ],
  "divisions": [
    {
      "id": "DIV-004",
      "name": "Riverbank",
      "estateId": "EST-002",
      "operationalStatus": "normal"
    },
    {
      "id": "DIV-005",
      "name": "East Hills",
      "estateId": "EST-002",
      "operationalStatus": "normal"
    },
    {
      "id": "DIV-006",
      "name": "West Terrace",
      "estateId": "EST-002",
      "operationalStatus": "normal"
    }
  ],
  "divisionQuarantines": [],
  "observations": [
    {
      "id": "OBS-004",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-004",
        "name": "Riverbank"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-004",
        "name": "Algal leaf spot"
      },
      "capturedAt": "2026-10-05T11:52:00+05:30",
      "reviewStatus": "flagged",
      "gpsAccuracyM": 9,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-005",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-005",
        "name": "East Hills"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-001",
        "name": "Blister blight"
      },
      "capturedAt": "2026-10-06T13:15:00+05:30",
      "reviewStatus": "resubmitted",
      "gpsAccuracyM": 10,
      "catalogVersion": 2,
      "revisionNumber": 2,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-006",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-006",
        "name": "West Terrace"
      },
      "fieldWorker": {
        "id": "USR-010",
        "fullName": "Ravindu Kumara"
      },
      "suspectedDisease": {
        "id": "DIS-002",
        "name": "Grey blight"
      },
      "capturedAt": "2026-10-07T13:18:00+05:30",
      "reviewStatus": "decision",
      "gpsAccuracyM": 11,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-013",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-004",
        "name": "Riverbank"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-001",
        "name": "Blister blight"
      },
      "capturedAt": "2026-10-14T11:49:00+05:30",
      "reviewStatus": "submitted",
      "gpsAccuracyM": 18,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-014",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-005",
        "name": "East Hills"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-002",
        "name": "Grey blight"
      },
      "capturedAt": "2026-10-15T14:15:00+05:30",
      "reviewStatus": "in_review",
      "gpsAccuracyM": 19,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": "ASG-001",
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-015",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-006",
        "name": "West Terrace"
      },
      "fieldWorker": {
        "id": "USR-010",
        "fullName": "Ravindu Kumara"
      },
      "suspectedDisease": {
        "id": "DIS-003",
        "name": "Brown blight"
      },
      "capturedAt": "2026-10-16T13:15:00+05:30",
      "reviewStatus": "verified",
      "gpsAccuracyM": 20,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-022",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-004",
        "name": "Riverbank"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-002",
        "name": "Grey blight"
      },
      "capturedAt": "2026-10-04T11:46:00+05:30",
      "reviewStatus": "submitted",
      "gpsAccuracyM": 9,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-023",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-005",
        "name": "East Hills"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-003",
        "name": "Brown blight"
      },
      "capturedAt": "2026-10-05T09:12:00+05:30",
      "reviewStatus": "referred",
      "gpsAccuracyM": 10,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-024",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-006",
        "name": "West Terrace"
      },
      "fieldWorker": {
        "id": "USR-010",
        "fullName": "Ravindu Kumara"
      },
      "suspectedDisease": {
        "id": "DIS-004",
        "name": "Algal leaf spot"
      },
      "capturedAt": "2026-10-06T13:12:00+05:30",
      "reviewStatus": "flagged",
      "gpsAccuracyM": 11,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": "ASG-005",
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-031",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-004",
        "name": "Riverbank"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-003",
        "name": "Brown blight"
      },
      "capturedAt": "2026-10-13T11:43:00+05:30",
      "reviewStatus": "submitted",
      "gpsAccuracyM": 18,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-032",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-005",
        "name": "East Hills"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-004",
        "name": "Algal leaf spot"
      },
      "capturedAt": "2026-10-14T12:56:00+05:30",
      "reviewStatus": "verified",
      "gpsAccuracyM": 19,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-033",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-006",
        "name": "West Terrace"
      },
      "fieldWorker": {
        "id": "USR-010",
        "fullName": "Ravindu Kumara"
      },
      "suspectedDisease": {
        "id": "DIS-001",
        "name": "Blister blight"
      },
      "capturedAt": "2026-10-15T13:09:00+05:30",
      "reviewStatus": "in_review",
      "gpsAccuracyM": 20,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-040",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-004",
        "name": "Riverbank"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-004",
        "name": "Algal leaf spot"
      },
      "capturedAt": "2026-10-03T11:40:00+05:30",
      "reviewStatus": "flagged",
      "gpsAccuracyM": 9,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-041",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-005",
        "name": "East Hills"
      },
      "fieldWorker": {
        "id": "USR-009",
        "fullName": "Hiruni Nadeesha"
      },
      "suspectedDisease": {
        "id": "DIS-001",
        "name": "Blister blight"
      },
      "capturedAt": "2026-10-04T12:53:00+05:30",
      "reviewStatus": "correction_requested",
      "gpsAccuracyM": 10,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    },
    {
      "id": "OBS-042",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-006",
        "name": "West Terrace"
      },
      "fieldWorker": {
        "id": "USR-010",
        "fullName": "Ravindu Kumara"
      },
      "suspectedDisease": {
        "id": "DIS-002",
        "name": "Grey blight"
      },
      "capturedAt": "2026-10-05T13:06:00+05:30",
      "reviewStatus": "decision",
      "gpsAccuracyM": 11,
      "catalogVersion": 2,
      "revisionNumber": 1,
      "assignmentId": null,
      "finalisedAt": null,
      "archivedAt": null,
      "processEndedAt": null
    }
  ],
  "corrections": [
    {
      "id": "COR-005",
      "observation": {
        "id": "OBS-005",
        "estate": {
          "id": "EST-002",
          "name": "Riverbend Tea Estate"
        },
        "division": {
          "id": "DIV-005",
          "name": "East Hills"
        },
        "fieldWorker": {
          "id": "USR-009",
          "fullName": "Hiruni Nadeesha"
        },
        "suspectedDisease": {
          "id": "DIS-001",
          "name": "Blister blight"
        },
        "capturedAt": "2026-10-06T13:15:00+05:30",
        "reviewStatus": "resubmitted",
        "gpsAccuracyM": 10,
        "catalogVersion": 2,
        "revisionNumber": 2,
        "assignmentId": null,
        "finalisedAt": null,
        "archivedAt": null,
        "processEndedAt": null
      },
      "requestedBy": {
        "id": "USR-003",
        "fullName": "Malini Fernando"
      },
      "requestedAt": "2026-10-06",
      "requestedRevision": 2,
      "items": [
        "Retake a clearer image",
        "Confirm symptom details"
      ],
      "message": "Please retake a clearer image and confirm symptom details.",
      "status": "resubmitted",
      "version": 1,
      "revision": {
        "id": "OBSR-005-2",
        "number": 2,
        "submittedAt": "2026-10-20T09:00:00+05:30",
        "changes": [
          {
            "field": "Field notes",
            "before": "Synthetic field note for observation OBS-005; not a real diagnosis.",
            "after": "Updated synthetic symptom description"
          }
        ]
      },
      "appliedRevision": null,
      "approvedAt": null,
      "appliedAt": null,
      "rejection": null,
      "evidenceImageId": "IMG-005"
    },
    {
      "id": "COR-041",
      "observation": {
        "id": "OBS-041",
        "estate": {
          "id": "EST-002",
          "name": "Riverbend Tea Estate"
        },
        "division": {
          "id": "DIV-005",
          "name": "East Hills"
        },
        "fieldWorker": {
          "id": "USR-009",
          "fullName": "Hiruni Nadeesha"
        },
        "suspectedDisease": {
          "id": "DIS-001",
          "name": "Blister blight"
        },
        "capturedAt": "2026-10-04T12:53:00+05:30",
        "reviewStatus": "correction_requested",
        "gpsAccuracyM": 10,
        "catalogVersion": 2,
        "revisionNumber": 1,
        "assignmentId": null,
        "finalisedAt": null,
        "archivedAt": null,
        "processEndedAt": null
      },
      "requestedBy": {
        "id": "USR-003",
        "fullName": "Malini Fernando"
      },
      "requestedAt": "2026-10-04",
      "requestedRevision": 2,
      "items": [
        "Retake a clearer image",
        "Confirm symptom details"
      ],
      "message": "Please retake a clearer image and confirm symptom details.",
      "status": "requested",
      "version": 1,
      "revision": null,
      "appliedRevision": null,
      "approvedAt": null,
      "appliedAt": null,
      "rejection": null,
      "evidenceImageId": null
    }
  ],
  "referrals": [
    {
      "id": "REF-006",
      "observation": {
        "id": "OBS-006",
        "estate": {
          "id": "EST-002",
          "name": "Riverbend Tea Estate"
        },
        "division": {
          "id": "DIV-006",
          "name": "West Terrace"
        },
        "fieldWorker": {
          "id": "USR-010",
          "fullName": "Ravindu Kumara"
        },
        "suspectedDisease": {
          "id": "DIS-002",
          "name": "Grey blight"
        },
        "capturedAt": "2026-10-07T13:18:00+05:30",
        "reviewStatus": "decision",
        "gpsAccuracyM": 11,
        "catalogVersion": 2,
        "revisionNumber": 1,
        "assignmentId": null,
        "finalisedAt": null,
        "archivedAt": null,
        "processEndedAt": null
      },
      "expert": {
        "id": "USR-005",
        "fullName": "Dr Tara Wijesinghe"
      },
      "referredBy": {
        "id": "USR-003",
        "fullName": "Malini Fernando"
      },
      "referredAt": "2026-10-07T13:00:00+05:30",
      "note": null,
      "linkStatus": "linked",
      "caseId": "CASE-006",
      "caseCreatedAt": "2026-10-07T14:00:00+05:30",
      "caseStatus": "diagnosed",
      "diagnosis": {
        "id": "DIAG-006",
        "disease": {
          "id": "DIS-002",
          "name": "Grey blight"
        },
        "at": "2026-10-07T15:00:00+05:30",
        "statement": "Expert-reviewed demo diagnosis; not machine-generated",
        "severity": null
      }
    },
    {
      "id": "REF-023",
      "observation": {
        "id": "OBS-023",
        "estate": {
          "id": "EST-002",
          "name": "Riverbend Tea Estate"
        },
        "division": {
          "id": "DIV-005",
          "name": "East Hills"
        },
        "fieldWorker": {
          "id": "USR-009",
          "fullName": "Hiruni Nadeesha"
        },
        "suspectedDisease": {
          "id": "DIS-003",
          "name": "Brown blight"
        },
        "capturedAt": "2026-10-05T09:12:00+05:30",
        "reviewStatus": "referred",
        "gpsAccuracyM": 10,
        "catalogVersion": 2,
        "revisionNumber": 1,
        "assignmentId": null,
        "finalisedAt": null,
        "archivedAt": null,
        "processEndedAt": null
      },
      "expert": {
        "id": "USR-005",
        "fullName": "Dr Tara Wijesinghe"
      },
      "referredBy": {
        "id": "USR-003",
        "fullName": "Malini Fernando"
      },
      "referredAt": "2026-10-05",
      "note": null,
      "linkStatus": "linked",
      "caseId": "CASE-023",
      "caseCreatedAt": "2026-10-05",
      "caseStatus": "awaiting_diagnosis",
      "diagnosis": null
    },
    {
      "id": "REF-042",
      "observation": {
        "id": "OBS-042",
        "estate": {
          "id": "EST-002",
          "name": "Riverbend Tea Estate"
        },
        "division": {
          "id": "DIV-006",
          "name": "West Terrace"
        },
        "fieldWorker": {
          "id": "USR-010",
          "fullName": "Ravindu Kumara"
        },
        "suspectedDisease": {
          "id": "DIS-002",
          "name": "Grey blight"
        },
        "capturedAt": "2026-10-05T13:06:00+05:30",
        "reviewStatus": "decision",
        "gpsAccuracyM": 11,
        "catalogVersion": 2,
        "revisionNumber": 1,
        "assignmentId": null,
        "finalisedAt": null,
        "archivedAt": null,
        "processEndedAt": null
      },
      "expert": {
        "id": "USR-005",
        "fullName": "Dr Tara Wijesinghe"
      },
      "referredBy": {
        "id": "USR-003",
        "fullName": "Malini Fernando"
      },
      "referredAt": "2026-10-05",
      "note": null,
      "linkStatus": "linked",
      "caseId": "CASE-042",
      "caseCreatedAt": "2026-10-05",
      "caseStatus": "diagnosed",
      "diagnosis": {
        "id": "DIAG-042",
        "disease": {
          "id": "DIS-002",
          "name": "Grey blight"
        },
        "at": "2026-10-05",
        "statement": "Expert-reviewed demo diagnosis; not machine-generated",
        "severity": null
      }
    }
  ],
  "quarantine": [
    {
      "id": "QUA-002",
      "deviceObservationId": "QDEVOBS-002",
      "estate": {
        "id": "EST-002",
        "name": "Riverbend Tea Estate"
      },
      "division": {
        "id": "DIV-004",
        "name": "Riverbank"
      },
      "capturedAt": "2026-10-11T08:00:00+05:30",
      "quarantinedAt": "2026-10-11",
      "reason": "Demo offline scope mismatch",
      "state": "released_pending_ingest",
      "ingestReceipt": null,
      "decision": {
        "id": "QDEC-002",
        "outcome": "release",
        "by": {
          "id": "USR-003",
          "fullName": "Malini Fernando"
        },
        "at": "2026-10-20T10:00:00+05:30",
        "reason": "Synthetic supervisor decision"
      }
    }
  ],
  "decisions": [],
  "followUpObservationIds": [
    "OBS-024"
  ]
}
