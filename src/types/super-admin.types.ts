import type { CourseType } from "./common.types";

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface QrCode {
  id: string;
  image_url: string;
  bank_name: string;
  branch?: string;
  upi_id: string;
  account_number: string;
  ifsc_code: string;
  is_active: boolean;
  created_at: string;
}

/** A staff account offered in the enquiry sheet's Assigned To dropdown. */
export interface Assignee {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: string;
  /** How many enquiries are currently assigned to this user. */
  enquiry_count: number;
  created_at: string;
}

/** A staff account (Access Management user) not yet on the Assignee list. */
export interface AssigneeCandidate {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Course {
  id: string;
  name: string;
  course_type: CourseType;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}
