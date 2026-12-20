export type Tip = [string, string, string];
type Context = {
  part: string;
  batch: string;
  status: string;
  count: number;
  passed: number;
  rejected: number;
  first?: string;
  diameter?: number;
  tolerance?: number;
  reference?: number;
  conflict: boolean;
  leading?: string;
  reading?: string;
  counter?: number;
  check?: string;
  exposed: number;
  source?: string;
  stage: string;
  missing: string[];
};

export function pageTips(page: number, c: Context): Tip[] {
  const known = c.passed + c.rejected;
  const part: Tip = [
    '[aria-label="Selected component"]',
    "Choose a component",
    "You’re looking at " +
      c.part +
      " from batch " +
      c.batch +
      ". Use this list to switch parts. The same part stays selected across pages.",
  ];
  const status: Tip = [
    '[data-tip="readings"]',
    "Check the inspection result",
    c.status === "Unknown"
      ? "This part needs a diameter and a tolerance before it can be classified. Look for missing inspection fields."
      : c.part +
        " received a " +
        c.status +
        " result. This comes from the primary diameter measurement, even when the independent check disagrees.",
  ];
  const diameter: Tip = [
    '[data-tip="readings"] + p',
    "Read the allowed range",
    c.tolerance != null && c.diameter != null
      ? "The diameter is " +
        c.diameter +
        " mm. The target is 25 mm, so readings from " +
        Number((25 - c.tolerance).toFixed(8)) +
        " to " +
        Number((25 + c.tolerance).toFixed(8)) +
        " mm pass."
      : "The target is 25 mm. Find the allowed variation in the inspection record. A blank value means the range is unknown.",
  ];
  const gauge: Tip = [
    '[data-tip="readings"] + p + p',
    "Check the gauge",
    c.reference == null
      ? "There is no independent reading. Ask for a second measurement before deciding whether the part or the gauge is at fault."
      : c.status === "Unknown"
        ? "The reference alone cannot establish a pass or rejection. Check the primary reading and tolerance."
        : "The reference measured " +
          c.reference +
          " mm. " +
          (c.conflict
            ? "The two checks disagree. Remeasure with another instrument before changing the process."
            : "Both checks give the same result. Continue to the production records to look for contributing factors."),
  ];
  const missing: Tip = [
    '[data-tip="readings"] + p + p + p',
    "Check for gaps",
    c.missing.length
      ? "Missing or disconnected measurements include " +
        c.missing.slice(0, 3).join(", ") +
        ". Check the stage links in Evidence Explorer."
      : "All seven measurements are connected. A negative anomaly score means unusual readings. It cannot tell you which machine caused a defect.",
  ];
  const evidence: Tip = [
    '[data-tip="evidence"]',
    "Read the ranked causes",
    c.leading
      ? c.leading +
        " is the first lead for " +
        c.part +
        ". Higher points put a lead earlier in the list. They are not a percentage or proof."
      : "There is no ranked cause for this part. A pass may have no warning. For a rejection, review missing evidence and verify the gauge.",
  ];
  const detective: Tip = [
    '[data-tip="evidence"] ~ article:first-of-type p:first-of-type',
    "See what triggered the flag",
    c.reading ||
      "Compare the reading with its allowed range, then check how often earlier parts with this deviation failed.",
  ];
  const challenge: Tip = [
    '[data-tip="evidence"] ~ article:first-of-type p:nth-of-type(2)',
    "Look for counterexamples",
    c.counter
      ? c.counter +
        " earlier passing parts shared this condition and source. Open a linked ID to see what differed."
      : "No earlier pass matched this condition and source. That can happen with a small sample. It does not prove the cause.",
  ];
  const planner: Tip = [
    '[data-tip="planner"]',
    "Choose the next check",
    c.check
      ? "The first suggested check is “" +
        c.check +
        "”. The time beside it is an estimate. Record what the inspection actually finds."
      : "No follow-up is suggested for this part. If the result looks wrong, check the source measurements before acting.",
  ];
  const timeline: Tip = [
    '[data-tip="timeline"]',
    "Read the timeline",
    "Read from material to inspection. Each time is in UTC. Select a stage to check what was recorded at that moment.",
  ];
  const source: Tip = [
    '[data-tip="source"]',
    "Locate the original record",
    c.source
      ? "The selected " +
        c.stage +
        " event is " +
        c.source +
        ". For imported records, match the file name and row number to the export."
      : "No event is linked at this stage. Check the component and batch IDs in the original file.",
  ];
  const dna: Tip = [
    '[data-tip="dna"]',
    "Compare with passing parts",
    "The pass mean uses earlier passing parts. Compare the observed value with the limit first. The mean is a comparison, not a production limit.",
  ];
  const tips: Tip[][] = [
    [
      [
        ".title h1",
        "Start with one question",
        "Which parts failed inspection? Choose Next to follow along, or use Steps to jump to a topic.",
      ],
      [
        '[aria-label="Period"]',
        "Choose a time window",
        "All records includes the full dataset. Last 6h shows the six hours leading up to the latest recorded event.",
      ],
      [
        ".kpis section:first-child",
        "Count the parts",
        c.count +
          " components appear in this period. Each component counts once, even if it has records from five stages.",
      ],
      [
        ".kpis section:nth-child(2)",
        "Find rejected parts",
        c.rejected +
          " parts failed the diameter check. A rejection tells you which parts need investigation, not why they failed.",
      ],
      [
        ".kpis section:nth-child(3)",
        "Calculate the rejection rate",
        known
          ? c.rejected +
            " rejected ÷ " +
            known +
            " known results × 100 = " +
            ((100 * c.rejected) / known).toFixed(1) +
            "%. Unknown results are excluded."
          : "This period has no known inspection results. Check the diameter and tolerance fields.",
      ],
      [
        ".kpis section:nth-child(4)",
        "Check how many passed",
        c.passed +
          " passed. " +
          (c.count - known) +
          " have an unknown result. A passing part can still carry a process warning.",
      ],
      [
        ".twin",
        "Trace the production line",
        "Read from material to inspection. Choose a machine after the tour to see its event in Factory Twin. On a phone, swipe to see more stages.",
      ],
      [
        ".twin button:nth-child(3)",
        "Read the stage flags",
        "CNC means machining. A flag points to a possible issue at that stage. A part can have several flags, so don’t add the counts.",
      ],
      [
        ".chart",
        "Find a spike",
        "Hover over the line to see the rejection rate for a time interval. Check the production events around a spike before deciding what caused it.",
      ],
      [
        ".bars",
        "Read the cause bars",
        c.rejected
          ? "Each bar counts parts with that leading hypothesis. Select a bar to inspect an example."
          : "No rejected parts appear in this period. Widen the time window to look for examples.",
      ],
      [
        '[data-tip="recent"]',
        "Pick a part to investigate",
        c.first
          ? "Try " +
            c.first +
            ". Choose its ID in the table after the tour, then open Help & guide again for the investigation steps."
          : "Use View all to open the records list. Clear the Reject filter to see passing parts too.",
      ],

      [
        ".top button.link",
        "Review the demo results",
        "Choose Evaluation and then View saved results to inspect the synthetic trials. The server edition supports file imports and new trials.",
      ],
      [
        ".top .primary",
        "Practice with your own files",
        "Choose Import data, then Use example files to try five sample exports. Each import screen has a Help button for the next steps.",
      ],
    ],
    [
      part,
      [
        ".twin",
        "Start at raw material",
        "Each machine represents one stage for the selected component. Select a machine after this tour to see its event details below.",
      ],
      [
        ".twin button:first-child",
        "Check the supplier",
        "Look for the supplier and carbon content. If several affected parts share the same batch, compare their material records.",
      ],
      [
        ".twin button:nth-child(2)",
        "Check the furnace",
        "Temperature tells you how hot the furnace was. Duration tells you how long the material stayed there. Review both together.",
      ],
      [
        ".twin button:nth-child(3)",
        "Check the cutting tool",
        "Compare tool wear and spindle speed. Use the tool ID to identify other parts made with the same tool.",
      ],
      [
        ".twin button:nth-child(4)",
        "Check assembly",
        "Look for unusually high or low force. The fixture ID identifies the equipment that held the part.",
      ],
      [
        ".twin button:nth-child(5)",
        "Read the final result",
        "Inspection compares the primary measurement with its allowed range. Check the reference reading too, especially on a rejection.",
      ],
      [
        ".body > .tools button:first-child",
        "Rewind to the beginning",
        "Rewind selects the first stage. It does not change any measurements.",
      ],
      [
        ".body > .tools button:nth-child(2)",
        "Play and pause",
        "Play moves one stage at a time. Pause at a deviation to inspect the values before moving on.",
      ],
      [
        '[aria-label="Replay speed"]',
        "Slow down the replay",
        "Choose 0.5× for a slower replay or 2× for a quick review. Use the timestamps for actual elapsed time.",
      ],
      timeline,
      source,
      [
        ".body > .tools button:last-child",
        "Start the investigation",
        "Choose Investigate to compare this part with earlier records and see possible causes.",
      ],
    ],
    [
      part,
      status,
      diameter,
      gauge,
      missing,
      evidence,
      detective,
      [
        '[data-tip="evidence"] ~ article:first-of-type h2',
        "Compare earlier rejection counts",
        "In the Detective text, 2/10 would mean two rejections among ten earlier parts. Compare the groups with and without the deviation. A zero denominator means no data.",
      ],
      challenge,
      [
        '[data-tip="evidence"] ~ article:first-of-type > button',
        "Verify the source",
        "Open Validated source to see the linked event. Check the machine, timestamp and units before accepting the reading.",
      ],
      planner,
      dna,
      [
        '[data-tip="containment"]',
        "Check other exposed parts",
        c.exposed +
          " other parts share a batch, tool or nearby equipment use. Select one to investigate it separately. Exposure alone is not a rejection.",
      ],
      [
        '[data-tip="memory"]',
        "Find a previous fix",
        "Search for a part ID, cause or corrective action. Cases with a matching deviation appear first. Notes stay in this browser.",
      ],
      [
        '[aria-label="Confirmed cause"]',
        "Save a verified finding",
        "After an engineer confirms the cause, select it, describe the action and result, check Engineer verified and choose Save case.",
      ],
      [
        '[placeholder="Search records"]',
        "Look up a record",
        "Enter a part ID such as " +
          c.part +
          " or paste a batch or tool ID. Select a matching row to open that investigation.",
      ],
      [
        '[aria-label="Status"]',
        "Find warnings on passing parts",
        "Choose Process warning to see parts that passed inspection but showed a significant deviation. Choose All to clear the status filter.",
      ],
    ],
    [
      part,
      [
        ".react-flow",
        "Read the path",
        "Follow the connected boxes from material to inspection. Each box represents one source event. The lines show process order, not proven cause.",
      ],
      [
        ".react-flow__node",
        "Inspect a stage",
        "Choose a box to load its details below. A missing box label or gap means a source link needs checking.",
      ],
      [
        ".react-flow__controls",
        "Zoom into the graph",
        "Use plus and minus to zoom. Fit view brings all the stages back into the frame. Drag the background to move around.",
      ],
      timeline,
      source,
      [
        ".fields",
        "Verify the identifiers",
        "Match the part, batch and event time with the source file. For corrected imports, compare the original IDs with the linked IDs.",
      ],
      dna,
      [
        '[data-tip="dna"] + div thead',
        "Read the measurement table",
        "Observed is this part’s reading. Limit is the permitted range. A dash means no value is available. Choose a source ID to jump to its stage.",
      ],
    ],
    [
      part,
      [
        ".body > .grid2 section:first-child header",
        "Test one change at a time",
        "Start with the leading hypothesis. Change a single value first so you can tell which adjustment changed the outcome.",
      ],
      [
        ".body > .grid2 label:first-of-type",
        "Try a tool wear example",
        "Enter 0.2 mm to try nominal tool wear. Watch the simulated diameter. If it still fails, another deviation may matter.",
      ],
      [
        ".body > .grid2 label:nth-of-type(7)",
        "Separate gauge error from damage",
        "Setting gauge offset to zero simulates a corrected reading. It does not change the physical part.",
      ],
      [
        ".body > .grid2 label:last-of-type",
        "Set the cost of one rejection",
        "Enter the cost of rejecting one component in dollars. Adjusting this amount changes the cost comparison, not the pass or reject result.",
      ],
      [
        ".body > .grid2 article:first-of-type",
        "Read the original outcome",
        "Recorded shows the original diameter and disposition. Use it as the starting point for every comparison.",
      ],
      [
        ".body > .grid2 article:nth-of-type(2)",
        "Compare the simulated result",
        "A simulated pass means the model puts the reading inside the allowed range. Confirm any change with real measurements.",
      ],
      [
        ".body > .grid2 .tools button:first-child",
        "Test all corrections",
        "Correct to nominal resets every process parameter to its target. Compare this result with your single change.",
      ],
      [
        ".body > .grid2 .tools button:last-child",
        "Reset the experiment",
        "Restore original brings the recorded parameters back. Your source records stay untouched throughout.",
      ],
      [
        ".body > section:first-of-type p",
        "Complete the evidence path",
        "This part lacks a complete inspection or process history. Check for missing measurements in Evidence Explorer or select another part.",
      ],
    ],
    [
      [
        ".body section:first-child header h2",
        "What does this test?",
        "Both engines investigate synthetic records. They see the same measurements. The injected causes are revealed only when predictions are scored.",
      ],
      [
        '[aria-label="First seed"]',
        "Repeat an experiment",
        "A seed is a number that recreates the same synthetic cases. Keep it unchanged when comparing two runs.",
      ],
      [
        ".body form button:first-of-type",
        "Try different cases",
        "Randomize chooses a new starting seed. It does not start a trial until you choose Run evaluation.",
      ],
      [
        ".body form .primary",
        "Run the comparison",
        "Choose Run evaluation and wait for the results. Your imported production records are not used. Reopen Help after the run to read each metric.",
      ],
      [
        ".body > .tools button:first-child",
        "Choose the harder test",
        "Mixed trials include missing records, noisy measurements and unrelated deviations. Original benchmark uses the simpler fixed cases.",
      ],
      [
        ".body .kpis section:first-child",
        "Interpret top-1",
        "Top-1 asks whether the first suggestion matches an injected cause. Missed cases stay in the denominator.",
      ],
      [
        ".body .kpis section:nth-child(2)",
        "Interpret top-3",
        "Top-3 also accepts a correct second or third suggestion. A gap above top-1 means a lower-ranked clue helped.",
      ],
      [
        ".body .kpis section:nth-child(3)",
        "Separate detection from diagnosis",
        "Detection recall counts any alert on a fault case. An alert can still name the wrong cause.",
      ],
      [
        ".body .kpis section:nth-child(4)",
        "Check unnecessary alerts",
        "Normal false alerts count healthy cases that triggered a warning. A lower rate means fewer unnecessary checks.",
      ],
      [
        ".body .overflow-auto table thead",
        "Compare fault types",
        "Look for a cause with lower top-1 than top-3. Check coverage to see how much connected evidence was available.",
      ],
      [
        ".body .row",
        "Read the paired results",
        "Previous and current scores use identical cases. Multi-fault recall counts true causes found. Precision counts how many suggested causes were correct.",
      ],
      [
        ".body > .tools button:last-of-type",
        "Audit the cases",
        "Download case results to compare each ranked list with the injected causes. These scores only describe synthetic trials.",
      ],
    ],
    [
      part,
      status,
      diameter,
      gauge,
      evidence,
      detective,
      challenge,
      planner,
      dna,
      [
        '[data-tip="timeline"]',
        "Review the event order",
        "Check the recorded UTC times for missing events. Document any gaps before sharing conclusions.",
      ],
      [
        ".body > .tools",
        "Save your report",
        "Select Print / Save PDF. In the browser window choose Save as PDF, check the preview and select a file location.",
      ],
    ],
  ];
  return tips[page];
}

export const imports: Tip[][] = [
  [
    [
      ".fusionBody h2",
      "Choose your data",
      "Start with the sample files for practice. For your own records, use only authorized non-sensitive data.",
    ],
    [
      ".fusion .drop",
      "Prepare the files",
      "Use CSV or single-sheet XLSX with a header, or JSON with one flat object per row. Keep IDs such as 0012 as text so the zeros survive.",
    ],
    [
      ".fusion .drop",
      "Select the exports",
      "Choose files together or one at a time. Use different filenames. Use up to 12 files, 8 MB total and 15,000 rows.",
    ],
    [
      ".fusion .intro",
      "Practice with the five files",
      "Choose Use example files. This loads supplier, furnace, machining, assembly and inspection records for three components.",
    ],
    [
      ".fusionBody .row",
      "Review your file list",
      "Check each filename. Remove a file with ×. The download icon beside a practice file saves a template you can inspect.",
    ],
    [
      ".fusion .actions .primary",
      "Go to mapping",
      "Choose Map columns to inspect the file headers. No dataset is saved yet. Use Help again on the next screen.",
    ],
    [
      ".fusion .actions .link",
      "Return to the original demo",
      "This option exits the import and opens the original synthetic dataset. Use it only if you want to leave this draft.",
    ],
  ],
  [
    [
      ".fusion .sources",
      "Work through the tabs",
      "Select one file at a time. A warning triangle means a required field or stage still needs attention.",
    ],
    [
      '.fusion [aria-label="Source stage"]',
      "Verify the stage",
      "For example, choose CNC for a machining log. Choose Combined records only when each row has its own stage column.",
    ],
    [
      ".fusionBody > .tools input[type=checkbox]",
      "Check who shares this event",
      "Use Match by batch only when a single supplier certificate or furnace run applies to every component in that lot.",
    ],
    [
      '.mapgrid [aria-label="Record ID"]',
      "Identify the event",
      "Map the unique record ID, such as a furnace log number. It must be unique within the stage.",
    ],
    [
      '.mapgrid [aria-label="Component ID"]',
      "Identify the part",
      "Choose the serial number shared across systems. AX-102 and ax102 stay separate until you verify a correction.",
    ],
    [
      '.mapgrid [aria-label="Batch ID"]',
      "Link the material lot",
      "Choose the lot number. At least one record for each component must supply a consistent batch ID.",
    ],
    [
      '.mapgrid [aria-label="Event time"]',
      "Verify the timestamp",
      "Use an ISO time such as 2026-06-18T14:30:00+05:30. That becomes 09:00 UTC. A time without an offset is treated as UTC.",
    ],
    [
      '.mapgrid select[aria-label$=" unit"]:enabled',
      "Check the input unit",
      "Select the unit in the file. For example, 425 µm becomes 0.425 mm. Do not convert the reading twice.",
    ],
    [
      ".fusion .actions",
      "Review before saving",
      "Choose Check to find an incomplete mapping. Once the required fields are mapped, choose Preview dataset. Changing mappings resets row edits.",
    ],
  ],
  [
    [
      ".fusion .summary",
      "Count parts and events",
      "A shared supplier record can appear on several parts. In the practice example, 11 input rows produce 15 linked events on three components.",
    ],
    [
      ".fusion .summary div:nth-child(3)",
      "Understand conflicts",
      "Conflicts block import. Look for duplicate IDs, conflicting batch numbers or a stage that happened before its predecessor.",
    ],
    [
      ".fusion .intro h2",
      "Choose a conflict",
      "Select Resolve beside the affected row. Check the original export before changing a component, batch or time.",
    ],
    [
      ".fusionBody > .tools input[type=checkbox]",
      "Find missing evidence",
      "Turn on this filter to find incomplete parts. Missing stages break the path to earlier events. Blank readings remain unknown.",
    ],
    [
      ".fusion .parts",
      "Choose a component",
      "Select an ID on the left. In the example, AX-102 shows high tool wear and AX-103 shows a gauge disagreement.",
    ],
    [
      ".joined .row",
      "Inspect the linked readings",
      "Compare each stage with the source file and data row. Readings here use standard units. Edit lets you fix a verified mismatch.",
    ],
    [
      ".fusion label.warning",
      "Review omissions",
      "Check the partial paths and excluded rows before you acknowledge them. Return to the files if you need to recover a missing stage.",
    ],
    [
      ".fusion .actions",
      "Save the dataset",
      "Choose Import dataset to save a new local snapshot. The overview will switch to those records. Original files are not archived.",
    ],
  ],
  [
    [
      ".fusionBody h2",
      "Find the affected row",
      "Match the file name, data row and event ID to the export. Row 1 means the first data row after the header.",
    ],
    [
      ".fusionBody .intro",
      "Review possible matches",
      "Similar spelling is only a clue. Check the source and batch before selecting a suggested ID.",
    ],
    [
      '.fusionBody input[aria-label="Component ID"]',
      "Correct a component ID",
      "Type the verified serial number exactly, including punctuation and leading zeros.",
    ],
    [
      '.fusionBody input[aria-label="Batch ID"]',
      "Check the batch",
      "Use the lot ID from the certificate. Changing a shared batch event can affect more than one component.",
    ],
    [
      '.fusionBody input[aria-label="Event time"]',
      "Correct the time zone",
      "Check the original time and its offset. Do not change a time just to make the sequence fit.",
    ],
    [
      ".fusionBody label.row:last-of-type",
      "Exclude only verified duplicates",
      "An excluded event will be left out of this import. The original file is unchanged.",
    ],
    [
      ".fusion .actions",
      "Run the checks again",
      "Apply and recheck rebuilds the preview. Check the new event count and inspect the corrected component before importing.",
    ],
  ],
];
