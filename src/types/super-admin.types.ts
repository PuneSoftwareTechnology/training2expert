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

/** A name offered in the enquiry sheet's Assigned To dropdown. */
export interface Assignee {
  id: string;
  name: string;
  /** How many enquiries currently carry this name. */
  enquiry_count: number;
  created_at: string;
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
