import { pool } from "./config/db";

interface FormField {
  id: string;
  label: string;
  type: 'yes_no' | 'text' | 'number' | 'date' | 'table' | 'matrix' | 'challenge_table';
  required?: boolean;
  dependsOn?: { field: string; value: any };
  subFields?: FormField[];
  columns?: string[];    // ✅ add this
  rows?: any[];          // ✅ add this
}

interface Component {
  name: string;
  section: string;
  form_json: { fields: FormField[] };
}

const components: Component[] = [
  {
    name: "ACCESS TO JUSTICE",
    section: "ACCESS TO JUSTICE",
    form_json: {
      fields: [
        // ========== 1. Registry Management ==========
        {
          id: "reg_mgmt_duty_roster",
          label:
            "1. Registry Management – a) Is there a duty roster clearly outlining roles and responsibilities of Each Staff?",
          type: "yes_no",
        },
        {
          id: "reg_mgmt_duty_roster_challenges",
          label: "If no, what are the challenges?",
          type: "text",
          dependsOn: { field: "reg_mgmt_duty_roster", value: "No" },
        },
        {
          id: "reg_mgmt_virtual_registry",
          label: "a) Is there a Virtual Registry?",
          type: "yes_no",
        },
        {
          id: "reg_mgmt_designated_person",
          label:
            "b) Is there a designated person to attend to the Virtual Registry and matters/queries raised via email?",
          type: "yes_no",
        },
        {
          id: "reg_mgmt_data_liaison",
          label:
            "c) Does the Station/Division have a designated data liaison officer?",
          type: "yes_no",
        },
        {
          id: "reg_mgmt_monthly_returns",
          label:
            "d) Does the Station/Division submit by 5th of every month accurate returns to the Chief Justice and DSPOP?",
          type: "yes_no",
        },

        // ========== Principal Registry ==========
        {
          id: "principal_interaction_frequency",
          label:
            "Principal Registry – a) How often does your station interact with the Principal Registry?",
          type: "text",
        },
        {
          id: "principal_form30_60_challenges",
          label:
            "b) What challenges do you face in preparation and forwarding of Form 30 and 60 notices to the Principal Registry?",
          type: "text",
        },
        {
          id: "principal_improvements",
          label:
            "c) What improvements or additional support would you recommend to enhance efficiency and coordination with the Principal Registry?",
          type: "text",
        },

        // ========== Registry Management Checklist ==========
        {
          id: "checklist_completed_monthly",
          label:
            "Registry Management checklist – a) Is the Registry Management Checklist completed monthly and on time?",
          type: "yes_no",
        },
        {
          id: "checklist_designated_officer",
          label:
            "b) Is there a designated officer responsible for filling the checklist?",
          type: "yes_no",
        },
        {
          id: "checklist_challenges_monthly",
          label:
            "c) Are there any challenges in completing the checklist monthly?",
          type: "yes_no",
        },
        {
          id: "checklist_compliance_verified",
          label:
            "d) Is compliance with the checklist regularly verified at the station?",
          type: "yes_no",
        },
        {
          id: "checklist_used_to_improve",
          label: "e) Is the checklist used to improve registry performance?",
          type: "yes_no",
        },
        {
          id: "checklist_areas_need_improvement",
          label:
            "f) Are there areas of the Registry Management Checklist that need improvement?",
          type: "yes_no",
        },
        {
          id: "checklist_areas_state",
          label: "g) If yes kindly state which areas need improvement",
          type: "text",
          dependsOn: {
            field: "checklist_areas_need_improvement",
            value: "Yes",
          },
        },

        // ========== 2. Compliance with CRJ Guidelines ==========
        {
          id: "crj_compliance",
          label:
            "2. Is the Station/Division complying with the CRJ’s guidelines on efficient Registry Management?",
          type: "text",
        },

        // ========== 3. Court Fees ==========
        {
          id: "court_fees_verified",
          label:
            "3. Court Fees – e) Are fees assessed in the system verified for accuracy and debit notes raised incase of underassessment?",
          type: "yes_no",
        },
        {
          id: "court_fees_recorded",
          label:
            "f) Are fees assessed and receipted recorded in the case registers?",
          type: "yes_no",
        },
        {
          id: "court_fees_certificate",
          label:
            "g) Is a court fees certificate prepared confirming payment of all fees due for concluded matters before a decree is issued?",
          type: "yes_no",
        },
        {
          id: "court_fees_challenges",
          label: "If no, what are the challenges?",
          type: "text",
          dependsOn: { field: "court_fees_certificate", value: "No" },
        },

        // ========== 4. Proceedings and Appeal ==========
        {
          id: "proc_paginated",
          label:
            "4. Proceedings and Appeal – a) Are proceedings continuously paginated? (Case code/case no/year)",
          type: "yes_no",
        },
        {
          id: "proc_paginated_how",
          label: "If no, how are they being paginated?",
          type: "text",
          dependsOn: { field: "proc_paginated", value: "No" },
        },
        {
          id: "proc_typed_fifo",
          label:
            "b) Are proceedings typed continuously on a first in first out basis?",
          type: "yes_no",
        },
        {
          id: "proc_proceedings_register",
          label: "c) Are they recorded in the proceedings register?",
          type: "yes_no",
        },
        {
          id: "proc_pending_appeals",
          label:
            "d) Are there pending records of appeals to the Court of Appeal?",
          type: "yes_no",
        },
        {
          id: "proc_pending_count",
          label: "If yes, how many are pending typing of proceedings?",
          type: "number",
          dependsOn: { field: "proc_pending_appeals", value: "Yes" },
        },
        {
          id: "proc_coa_register",
          label: "e) Is there a register to track the pending appeals to CoA?",
          type: "yes_no",
        },
        {
          id: "proc_coa_tracking",
          label: "If no, how are they tracked?",
          type: "text",
          dependsOn: { field: "proc_coa_register", value: "No" },
        },
        {
          id: "proc_appeals_registered",
          label: "f) Are appeals registered upon receipt of notice of appeal?",
          type: "yes_no",
        },
        {
          id: "proc_bring_up_system",
          label: "g) Is there a bring up system for lower court records?",
          type: "yes_no",
        },
        {
          id: "proc_pending_lower_court",
          label:
            "h) How many High Court Appeals are pending due to lack of lower court records?",
          type: "number",
        },
        {
          id: "proc_lower_court_tracking",
          label: "Is there a register to track them/how are they tracked?",
          type: "text",
        },

        // ========== 5. Access to justice to vulnerable Groups ==========
        {
          id: "vuln_measures",
          label:
            "5. Access to justice to vulnerable Groups – a) What measures have you put in place to ensure vulnerable groups can access court services easily?",
          type: "text",
        },
        {
          id: "vuln_support_services",
          label:
            "b) What specific support services or procedures are available for vulnerable court users (e.g., priority hearings, interpreters, guidance)?",
          type: "text",
        },
        {
          id: "vuln_challenges_improvements",
          label:
            "c) What key challenges does your Station/Division face in serving vulnerable groups, and what improvements are needed?",
          type: "text",
        },
      ],
    },
  },

 {
  name: "COURT FILE INTEGRITY",
  section: "COURT FILE INTEGRITY",
  form_json: {
    fields: [
      // 1. Case/File Management – a) Management of case registers (matrix)
      {
        id: "case_registers_matrix",
        label: "1. Case/File Management – a) Management of case registers",
        type: "matrix",
        columns: [
          "Case register",
          "Register in use (correct/improvised) – if improvised specify which register is in use and if customised",
          "Continuously updated",
          "Reviewed/checked for accuracy and completeness",
        ],
        rows: [
          // CRIMINAL CASES section
          { name: "CRIMINAL CASES", isSectionHeader: true, colspan: 4 },
          { name: "Murder", indent: 1, parentSection: "CRIMINAL CASES" },
          { name: "Appeals", indent: 1, parentSection: "CRIMINAL CASES" },
          { name: "Revision", indent: 1, parentSection: "CRIMINAL CASES" },
          { name: "Criminal Misc.", indent: 1, parentSection: "CRIMINAL CASES" },
          { name: "2nd Appeal", indent: 1, parentSection: "CRIMINAL CASES" },
          
          // CIVIL CASES section
          { name: "CIVIL CASES", isSectionHeader: true, colspan: 4 },
          { name: "Civil suit", indent: 1, parentSection: "CIVIL CASES" },
          { name: "Civil Misc.", indent: 1, parentSection: "CIVIL CASES" },
          { name: "Appeals", indent: 1, parentSection: "CIVIL CASES" },
          
          // FAMILY CASES section
          { name: "FAMILY CASES", isSectionHeader: true, colspan: 4 },
          { name: "Probate & Administration", indent: 1, parentSection: "FAMILY CASES" },
          { name: "Matrimonial Property Cause", indent: 1, parentSection: "FAMILY CASES" },
          { name: "Adoption", indent: 1, parentSection: "FAMILY CASES" },
          { name: "Family Misc.", indent: 1, parentSection: "FAMILY CASES" },
          { name: "Family Appeals", indent: 1, parentSection: "FAMILY CASES" },
          
          // COMMERCIAL CASES section
          { name: "COMMERCIAL CASES", isSectionHeader: true, colspan: 4 },
          { name: "Commercial suit/civil", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Commercial Petition", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Commercial Misc.", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Commercial Appeal", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Income Tax Appeal", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Insolvency Notices", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Insolvency Cause", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Insolvency Petition", indent: 1, parentSection: "COMMERCIAL CASES" },
          { name: "Arbitration", indent: 1, parentSection: "COMMERCIAL CASES" },
          
          // JUDICIAL REVIEW section
          { name: "JUDICIAL REVIEW", isSectionHeader: true, colspan: 4 },
          { name: "Judicial Review", indent: 1, parentSection: "JUDICIAL REVIEW" },
          { name: "Judicial Review Misc", indent: 1, parentSection: "JUDICIAL REVIEW" },
          
          // CONSTITUTIONAL AND HUMAN RIGHTS section
          { name: "CONSTITUTIONAL AND HUMAN RIGHTS", isSectionHeader: true, colspan: 4 },
          { name: "Constitutional Petition", indent: 1, parentSection: "CONSTITUTIONAL AND HUMAN RIGHTS" },
          { name: "Miscellaneous Petition", indent: 1, parentSection: "CONSTITUTIONAL AND HUMAN RIGHTS" },
        ],
      },
      {
        id: "movement_registers",
        label: "b) Are movement registers maintained and updated in the format provided in the Registry Manual?",
        type: "yes_no",
      },
      {
        id: "movement_registers_missing",
        label: "What is missing?",
        type: "text",
        dependsOn: { field: "movement_registers", value: "No" },
      },
      {
        id: "designated_staff_files",
        label: "c) Are there designated staff to handle files?",
        type: "yes_no",
      },
      {
        id: "mail_register",
        label: "d) Is there a mail register?",
        type: "yes_no",
      },
      {
        id: "file_audits_conducted",
        label: "e) Are regular file audits conducted and reports prepared?",
        type: "yes_no",
      },
      {
        id: "file_audits_when",
        label: "If yes, when?",
        type: "text",
        dependsOn: { field: "file_audits_conducted", value: "Yes" },
      },
      // 2. Compliance with the Registry Operations Manual
      {
        id: "color_coded_cover",
        label: "2. Compliance with the Registry Operations Manual – a) Is the correct color coded file cover in use?",
        type: "yes_no",
      },
      {
        id: "minute_sheets",
        label: "b) Are minute sheets maintained and updated in each case file?",
        type: "yes_no",
      },
      {
        id: "occurrence_book",
        label: "c) Does the station/division maintain an occurrence book?",
        type: "yes_no",
      },
      {
        id: "missing_files",
        label: "d) Are there any missing files?",
        type: "yes_no",
      },
      {
        id: "missing_file_register",
        label: "e) Is a missing file register maintained and continuously updated?",
        type: "yes_no",
      },
      {
        id: "missing_files_handling",
        label: "f) How are missing files handled?",
        type: "text",
      },
      {
        id: "designated_staff_execution",
        label: "g) Is there a designated staff handling execution of orders and decrees?",
        type: "yes_no",
      },
      {
        id: "orders_extracted",
        label: "h) Are orders extracted immediately upon delivery of Judgement?",
        type: "yes_no",
      },
      {
        id: "orders_challenges",
        label: "If no, what are the challenges?",
        type: "text",
        dependsOn: { field: "orders_extracted", value: "No" },
      },
      {
        id: "execution_register",
        label: "i) Is there an Execution/Order register?",
        type: "yes_no",
      },
      {
        id: "execution_tracking",
        label: "If no, how are they tracked?",
        type: "text",
        dependsOn: { field: "execution_register", value: "No" },
      },
      // 3. Records Management
      {
        id: "records_audit",
        label: "3. Records Management – a) Are regular file audits conducted and reports prepared to ascertain the status of files?",
        type: "yes_no",
      },
      {
        id: "records_audit_last_date",
        label: "When was the audit last conducted?",
        type: "text",
        dependsOn: { field: "records_audit", value: "Yes" },
      },
      {
        id: "concluded_separated",
        label: "b) Are concluded files separated from active files?",
        type: "yes_no",
      },
      {
        id: "records_manager",
        label: "c) Is there a records manager in the station/division?",
        type: "yes_no",
      },
      {
        id: "record_survey",
        label: "d) Is a record survey conducted to ascertain the volume of records to be appraised?",
        type: "yes_no",
      },
      {
        id: "files_appraised",
        label: "e) Are files appraised for disposal?",
        type: "yes_no",
      },
      {
        id: "appraisal_frequency",
        label: "If yes, how often?",
        type: "text",
        dependsOn: { field: "files_appraised", value: "Yes" },
      },
      {
        id: "appraisal_last_date",
        label: "Date of last appraisal",
        type: "date",
        dependsOn: { field: "files_appraised", value: "Yes" },
      },
      {
        id: "accessioning_register",
        label: "f) Is there an accessioning register maintained for files moved from the registry to the Archives?",
        type: "yes_no",
      },
      {
        id: "standardized_registers",
        label: "Does the station/Division maintain all the required standardized registers?",
        type: "yes_no",
      },
      {
        id: "registers_maintained",
        label: "g) Are they maintained and updated?",
        type: "yes_no",
      },
      // 4. Exhibit Management
      {
        id: "exhibit_register_store",
        label: "4. Exhibit Management – a) Is there a designated High Court exhibit register and store?",
        type: "yes_no",
      },
      {
        id: "exhibit_register_updated",
        label: "b) Is the register continuously updated?",
        type: "yes_no",
      },
      {
        id: "exhibits_labelled",
        label: "c) Are the exhibits labelled and tagged?",
        type: "yes_no",
      },
      // 5. Court Seals & Stamps
      {
        id: "court_seal",
        label: "5. Court Seals & Stamps – a) Is there a court seal?",
        type: "yes_no",
      },
      {
        id: "seal_storage",
        label: "b) How are they stored? Who is in charge?",
        type: "text",
      },
    ],
  },
},

  {
    name: "FURNITURE AND EQUIPMENT",
    section: "FURNITURE AND EQUIPMENT",
    form_json: {
      fields: [
        {
          id: "adequate_furniture",
          label:
            "a) Is there adequate furniture for use by the Station/Division?",
          type: "yes_no",
        },
        {
          id: "furniture_needs",
          label: "If no, what are the furniture needs?",
          type: "table",
          dependsOn: { field: "adequate_furniture", value: "No" },
          columns: ["Furniture required (type)", "No. required"],
          rows: [{ item: "" }, { item: "" }, { item: "" }],
        },
        {
          id: "proper_filing_cabinets",
          label: "b) Are there proper filing cabinets/shelves?",
          type: "yes_no",
        },
        {
          id: "files_location",
          label: "If no, where are the files filed?",
          type: "text",
          dependsOn: { field: "proper_filing_cabinets", value: "No" },
        },
        {
          id: "shelves_labelled",
          label: "c) Are the shelves labelled?",
          type: "yes_no",
        },
      ],
    },
  },

  {
    name: "EXPEDITIOUS DISPOSAL OF CASES",
    section: "EXPEDITIOUS DISPOSAL OF CASES",
    form_json: {
      fields: [
        // 1. Case Backlog
        {
          id: "backlog_strategy_exists",
          label:
            "1. Case Backlog – a) Is there a Station/Division-based case backlog reduction strategy(ies)?",
          type: "yes_no",
        },
        {
          id: "backlog_strategies",
          label: "What is/are the strategy(ies)?",
          type: "text",
          dependsOn: { field: "backlog_strategy_exists", value: "Yes" },
        },
        {
          id: "backlog_reports_prepared",
          label:
            "b) Are reports prepared after the execution of case backlog reduction strategy(ies)?",
          type: "yes_no",
        },
        {
          id: "backlog_last_carried_out",
          label:
            "c) When was the last case backlog reduction strategy carried out?",
          type: "text",
        },
        {
          id: "backlog_challenges_recommendations",
          label:
            "d) What are the challenges and recommendation on handling case backlog?",
          type: "challenge_table",
          columns: ["Challenges", "Recommendations"],
          rows: [],
        },

        // 2. Alternative Dispute Resolution Mechanism – CAM, AJS
        {
          id: "adr_mechanisms",
          label:
            "2. Alternative Dispute Resolution Mechanism – a) What are the Alternative Dispute Resolution mechanisms in use by the station/division? (CAM, AJS, etc.)",
          type: "text",
        },
        {
          id: "adr_register",
          label:
            "b) Is there a register in place to record/track the matters under the Alternative Dispute Resolution mechanism?",
          type: "yes_no",
        },
        {
          id: "adr_challenges_recommendations",
          label:
            "c) What are the challenges and recommendations on implementing and managing cases under Alternative Dispute Resolution mechanisms?",
          type: "challenge_table",
          columns: ["Challenges", "Recommendations"],
          rows: [],
        },

        // 3. Pro-bono Management
        {
          id: "probono_committee",
          label:
            "3. Pro-bono Management – Is there a probono committee in place?",
          type: "yes_no",
        },
        {
          id: "probono_record",
          label: "a) Is there a record of pro-bono claims and payments made?",
          type: "yes_no",
        },
        {
          id: "probono_pending_claims",
          label: "b) Are there any pending claims?",
          type: "yes_no",
        },
        {
          id: "probono_pending_count",
          label: "If yes, how many?",
          type: "number",
          dependsOn: { field: "probono_pending_claims", value: "Yes" },
        },
        {
          id: "probono_pending_amount",
          label: "And how much?",
          type: "text",
          dependsOn: { field: "probono_pending_claims", value: "Yes" },
        },
        {
          id: "probono_challenges_recommendations",
          label:
            "c) What are the challenges experienced in handling pro-bono matters and claims, and what are the recommendations?",
          type: "challenge_table",
          columns: ["Challenge", "Recommendations"],
          rows: [],
        },
      ],
    },
  },

  {
    name: "ADMINISTRATION AND MANAGEMENT",
    section: "ADMINISTRATION AND MANAGEMENT",
    form_json: {
      fields: [
        // 1. Leadership and management
        {
          id: "lmt_in_place",
          label: "1. Leadership and management – a) Is there an LMT in place?",
          type: "yes_no",
        },
        {
          id: "lmt_meetings_frequency",
          label: "b) How frequent are the LMT meetings?",
          type: "text",
        },
        {
          id: "lmt_guidelines",
          label:
            "c) Do you have the guidelines for establishment and operationalization of the LMT’s?",
          type: "text",
        },

        // 2. Employee Wellness
        {
          id: "staff_meetings",
          label: "2. Employee Wellness – a) Are staff meetings held?",
          type: "yes_no",
        },
        {
          id: "staff_meetings_frequency",
          label: "If Yes, How frequently?",
          type: "text",
          dependsOn: { field: "staff_meetings", value: "Yes" },
        },
        {
          id: "staff_meetings_reason",
          label: "If no, what is the reason?",
          type: "text",
          dependsOn: { field: "staff_meetings", value: "No" },
        },
        {
          id: "welfare_group",
          label: "b) Is there a staff welfare group?",
          type: "yes_no",
        },
        {
          id: "peer_review_group",
          label: "c) Is there a peer review group/committee in place?",
          type: "yes_no",
        },
        {
          id: "inhouse_sensitization",
          label: "d) Have you undertaken any inhouse sensitization?",
          type: "yes_no",
        },
        {
          id: "sensitization_areas",
          label: "If yes, what were the areas covered?",
          type: "text",
          dependsOn: { field: "inhouse_sensitization", value: "Yes" },
        },
      ],
    },
  },

  {
    name: "ICT PERSPECTIVE",
    section: "ICT PERSPECTIVE",
    form_json: {
      fields: [
        {
          id: "cts_outcomes_updated",
          label:
            "a) Are case outcomes continuously (daily) updated in the CTS?",
          type: "yes_no",
        },
        {
          id: "missing_outcomes",
          label: "b) Are there missing outcomes?",
          type: "yes_no",
        },
        {
          id: "missing_outcomes_count",
          label: "If yes, how many?",
          type: "number",
          dependsOn: { field: "missing_outcomes", value: "Yes" },
        },
        {
          id: "missing_outcomes_reports_shared",
          label: "Are missing outcome reports generated and shared?",
          type: "yes_no",
          dependsOn: { field: "missing_outcomes", value: "Yes" },
        },
        {
          id: "orders_processed_cts",
          label: "c) Are orders processed via the CTS?",
          type: "yes_no",
        },
        {
          id: "orders_cts_challenges",
          label: "If no, what are the challenges?",
          type: "text",
          dependsOn: { field: "orders_processed_cts", value: "No" },
        },
        {
          id: "proceedings_uploaded_cts",
          label: "d) Are proceedings typed and uploaded in the CTS?",
          type: "yes_no",
        },
        {
          id: "eservice_pending",
          label:
            "e) Are there pending E-service / Mapping and linking requests?",
          type: "yes_no",
        },
        {
          id: "eservice_pending_count",
          label: "How many?",
          type: "number",
          dependsOn: { field: "eservice_pending", value: "Yes" },
        },
        {
          id: "cts_challenges_recommendations",
          label:
            "f) What are the challenges and recommendations in the use of CTS/E-Filing?",
          type: "challenge_table",
          columns: ["Challenges", "Recommendations"],
          rows: [
            { challenges: "", recommendations: "" },
            { challenges: "", recommendations: "" },
            { challenges: "", recommendations: "" },
          ],
        },
      ],
    },
  },

  {
    name: "CUSTOMER PERSPECTIVE",
    section: "CUSTOMER PERSPECTIVE",
    form_json: {
      fields: [
        {
          id: "customer_care_desk",
          label: "1. Is there a customer care desk?",
          type: "yes_no",
        },
        {
          id: "customer_care_desk_manned",
          label: "If yes, is it manned?",
          type: "text",
          dependsOn: { field: "customer_care_desk", value: "Yes" },
        },
        {
          id: "desk_officer_trained",
          label: "2. Is the officer manning the customer care desk trained?",
          type: "yes_no",
        },
        {
          id: "feedback_register",
          label: "3. Is there a customer feedback register?",
          type: "yes_no",
        },
        {
          id: "service_delivery_charter",
          label: "4. Is there a Service Delivery Charter?",
          type: "text",
        },
        {
          id: "charter_compliance",
          label:
            "5. Is the station/Division complying with the Service delivery charter standards?",
          type: "text",
        },
        {
          id: "high_court_info_available",
          label:
            "6. Is information on High Court Operations available at the Customer Service Desks?",
          type: "text",
        },
        // 7. Stakeholder engagement forums
        {
          id: "open_day_held",
          label:
            "7. Are the following stakeholder engagement forums held: Open-day/Dialogue Day?",
          type: "yes_no",
        },
        {
          id: "open_day_frequency",
          label: "If Yes, How frequently?",
          type: "text",
          dependsOn: { field: "open_day_held", value: "Yes" },
        },
        {
          id: "bar_bench_held",
          label: "b) Bar-Bench?",
          type: "yes_no",
        },
        {
          id: "bar_bench_frequency",
          label: "If Yes, How frequently?",
          type: "text",
          dependsOn: { field: "bar_bench_held", value: "Yes" },
        },
        {
          id: "cuc_meetings_held",
          label: "c) CUC meetings?",
          type: "yes_no",
        },
        {
          id: "cuc_meetings_frequency",
          label: "If Yes, How frequently?",
          type: "text",
          dependsOn: { field: "cuc_meetings_held", value: "Yes" },
        },
        {
          id: "community_outreach",
          label: "8. Is there a customer/community outreach program?",
          type: "yes_no",
        },
        {
          id: "community_outreach_which",
          label: "If yes, which one(s)?",
          type: "text",
          dependsOn: { field: "community_outreach", value: "Yes" },
        },
      ],
    },
  },

  {
    name: "FINANCIAL PERSPECTIVE",
    section: "FINANCIAL PERSPECTIVE",
    form_json: {
      fields: [
        // 1. Implementation of Audit Issues Recommendations
        {
          id: "audit_report_received",
          label:
            "1. Implementation of Audit Issues Recommendations – Has your station/Division received an audit report?",
          type: "yes_no",
        },
        {
          id: "audit_report_date",
          label: "If yes, state date of the last audit report",
          type: "date",
          dependsOn: { field: "audit_report_received", value: "Yes" },
        },
        {
          id: "response_sent_to_audit",
          label:
            "2. Was a response to the recommendations sent to the Director Audit?",
          type: "yes_no",
        },
        {
          id: "response_sent_date",
          label: "If yes, state the date the response was sent",
          type: "date",
          dependsOn: { field: "response_sent_to_audit", value: "Yes" },
        },
        {
          id: "audit_summary_table",
          label:
            "3. Audit summary (registry management) findings and recommendations",
          type: "table",
          columns: [
            "Audit issue",
            "Finding from the audit report",
            "Recommendation in the audit report",
            "Implementation status from the station",
            "Evidence (take a sample from the station to support)",
          ],
          rows: [
            {
              audit_issue: "",
              finding: "",
              recommendation: "",
              implementation_status: "",
              evidence: "",
            },
          ],
        },
        {
          id: "all_recommendations_addressed",
          label:
            "From the review of the station audit report on registry management, have all Audit report recommendations been addressed?",
          type: "yes_no",
        },
        {
          id: "recommendations_challenges",
          label:
            "If no, what are the challenges encountered in addressing the Audit report recommendations?",
          type: "text",
          dependsOn: { field: "all_recommendations_addressed", value: "No" },
        },

        // 2. Greening Initiatives
        {
          id: "paperless_initiatives",
          label:
            "2. Greening Initiatives – a) How is the Station/Division implementing paperless initiatives to enhance efficiency and promote Green Justice?",
          type: "text",
        },
        {
          id: "energy_saving_measures",
          label:
            "b) What steps has the Station/Division taken to adopt energy-saving measures within its operations?",
          type: "text",
        },
        {
          id: "greening_impact",
          label:
            "c) How are these greening initiatives improving service delivery and sustainability at the Station/Division?",
          type: "text",
        },
      ],
    },
  },

  {
    name: "INNOVATION",
    section: "INNOVATION",
    form_json: {
      fields: [
        {
          id: "service_delivery_innovation",
          label: "1. Is there a Service delivery innovation?",
          type: "table",
          columns: [
            "Type of innovation",
            "What the innovation addresses",
            "Pioneer (invented by)",
          ],
          rows: [
            { type: "", addresses: "", pioneer: "" },
            { type: "", addresses: "", pioneer: "" },
            { type: "", addresses: "", pioneer: "" },
            { type: "", addresses: "", pioneer: "" },
          ],
        },
      ],
    },
  },
  {
    name: "Best Practices",
    section: "General",
    form_json: {
      fields: [
        {
          id: "best_practices",
          label: "1. Any best practices at the Station/Division?",
          type: "text",
        },
      ],
    },
  },
  {
    name: "GENERAL OBSERVATIONS AND REMARKS",
    section: "General",
    form_json: {
      fields: [
        {
          id: "general_remarks",
          label: "GENERAL OBSERVATIONS AND REMARKS:",
          type: "text",
        },
      ],
    },
  },
  {
    name: "INSPECTED BY",
    section: "Signoff",
    form_json: {
      fields: [
        {
          id: "inspected_by",
          label: "INSPECTED BY:",
          type: "table",
          columns: ["Name", "Signature"],
          rows: [
            { name: "", signature: "" },
            { name: "", signature: "" },
            { name: "", signature: "" },
            { name: "", signature: "" },
            { name: "", signature: "" },
            { name: "", signature: "" },
            { name: "", signature: "" },
            { name: "", signature: "" },
          ],
        },
      ],
    },
  },
];

export async function seedAccessToJustice() {
  for (const comp of components) {
    const exists = await pool.query(
      "SELECT id FROM components WHERE name = $1",
      [comp.name],
    );
    if (exists.rows.length === 0) {
      await pool.query(
        `INSERT INTO components (name, section, form_json)
         VALUES ($1, $2, $3)`,
        [comp.name, comp.section, JSON.stringify(comp.form_json)],
      );
      console.log(`✅ Inserted: ${comp.name}`);
    } else {
      console.log(`⏩ Skipped: ${comp.name} (already exists)`);
    }
  }
  console.log("\n🎉 ACCESS TO JUSTICE component seeded successfully!");
}

async function main() {
  try {
    await seedAccessToJustice();
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main();
}
