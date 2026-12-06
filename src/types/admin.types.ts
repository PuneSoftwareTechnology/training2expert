import type {
  CompletionStatus,
  DemoStatus,
  EnquiryType,
  EnrollmentStatus,
  Institute,
  LeadStatus,
  PaymentMode,
  PlacementStatus,
} from "./common.types";

export interface Enquiry {
  id: string;
  enquiry_date: string;
  name: string;
  phone: string;
  email?: string;
  course?: string;
  institute: Institute;
  enquiry_type?: EnquiryType;
  leadStatus: LeadStatus;
  demoStatus: DemoStatus;
  demo_date?: string;
  comment?: string;
  is_starred?: boolean;
  /** User id of the staff member the enquiry is assigned to. */
  assigned_to?: string | null;
  assigned_to_name?: string | null;
}

export interface Enrollment {
  id: string;
  student_id: string;
  name: string;
  email: string;
  phone: string;
  enrollment_status: EnrollmentStatus;
  institute: Institute;
  course: string;
  batch: string;
  /** Denormalized trainer name snapshot, kept in step with trainer_id. */
  trainer: string;
  /** The real trainer reference — names are not unique. */
  trainer_id?: string | null;
  start_date: string;
  end_date: string;
  completion_status: CompletionStatus;
  total_fee: number;
  installment1_amount?: number;
  installment1_date?: string;
  installment1_mode?: PaymentMode;
  installment2_amount?: number;
  installment2_date?: string;
  installment2_mode?: PaymentMode;
  installment3_amount?: number;
  installment3_date?: string;
  installment3_mode?: PaymentMode;
  placement_status: PlacementStatus;
  company_name?: string;
  certificate_url?: string;
}

export interface RecruiterShortlist {
  id: string;
  recruiterId: string;
  recruiterName: string;
  companyName: string;
  course: string;
  completionStatus: string;
  studentName: string;
  studentId: string;
  dateOfShortlist: string;
}

export interface RecruiterAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  companyName: string;
  designation: string;
  role: string;
  createdAt: string;
  lastLogin: string | null;
}

export interface CandidateReportRow {
  id: string;
  name: string;
  phone?: string;
  course: string;
  enrollmentId: string;
  completionStatus?: string;
  /** Only set once the course is Completed */
  courseEndDate?: string | null;
  city?: string;
  area?: string;
  itExperienceYears: number;
  technicalMarksScored: number;
  technicalTotalMarks: number;
  /** Admin-entered technical score out of 10 (0 = not rated yet). */
  technicalScore: number;
  communicationScore: number;
  remarks?: string;
  cvUrl?: string;
  isApproved: boolean;
  /** Set when an admin took the student off the recruiter portal. */
  recruiterHiddenReason: RecruiterHiddenReason | null;
  recruiterHiddenAt: string | null;
}

export type RecruiterHiddenReason =
  | "NOT_READY"
  | "PLACED"
  | "NOT_LOOKING"
  | "NOT_RESPONDING"
  | "OTHER";

export type HrPortalFilter = "INCLUDED" | "EXCLUDED";

export type CourseStatusFilter = "IN_PROGRESS" | "COMPLETED";

/** CV Status filter: PRESENT = CV uploaded, MISSING = not yet. */
export type CvStatusFilter = "PRESENT" | "MISSING";

export interface FeeDueRow {
  id: string;
  name: string;
  institute: string;
  course: string;
  batch: string | null;
  trainer: string | null;
  completionStatus: CompletionStatus;
  phone: string;
  totalFee: number;
  paidAmount: number;
  pendingAmount: number;
  daysSinceLastPayment: number;
}

export interface EnrollmentFigureRow {
  course: string;
  monthlyData: Record<string, number>;
  total: number;
}

export interface PlacementRow {
  /** Enrollment id */
  id: string;
  studentId: string;
  name: string;
  phone?: string;
  course: string;
  completionStatus: string;
  /** Only set once the course is Completed */
  courseEndDate?: string;
  isApproved: boolean;
  recruiterHiddenReason: RecruiterHiddenReason | null;
  recruiterHiddenAt: string | null;
  placementStatus: PlacementStatus;
  companyName?: string;
  contactedDate?: string;
  /** The student has uploaded a CV */
  hasCv: boolean;
}

export interface PlacementReportData {
  notContacted: PlacementRow[];
  contacted: PlacementRow[];
  courses: string[];
}

export interface TestAttemptResult {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  score: number;
  totalMarks: number;
  status: "in_progress" | "submitted" | "expired";
  startTime: string;
  submittedAt: string | null;
}
