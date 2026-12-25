export type UserRole = 'ADMIN' | 'USER';
export type HenType = 'MARGA' | 'MARGEE';
export type PreferenceType = 'MARGA' | 'MARGEE' | 'BOTH';
export type BatchStatus = 'ALLOCATED' | 'IN_PROGRESS' | 'SUBMITTED' | 'COMPLETED' | 'CANCELLED';
export type PhotoStage = 'BEFORE_CUTTING' | 'AFTER_CUTTING';

export interface User {
  id: number;
  username: string;
  phone: string;
  full_name: string;
  profile_photo?: string | null;
  role: UserRole;
  is_active: boolean;
  can_view_customer_phone: boolean;
  can_view_rates: boolean;
  assigned_batch_count?: number;
  last_login?: string | null;
  created_at?: string;
  temporary_password?: string;
  assigned_batches?: Array<{
    id: number;
    batch_code: string;
    batch_date: string;
    status: BatchStatus;
    customer_name: string;
  }>;
}

export interface Customer {
  id: number;
  name: string;
  whatsapp_number: string | null;
  address?: string | null;
  preference: PreferenceType;
  is_active?: boolean;
  created_at?: string;
}

export interface Purchase {
  id: number;
  purchase_date: string;
  supplier_name?: string | null;
  marga_count: number;
  marga_total_weight_kg: string;
  marga_cost_per_kg: string;
  margee_count: number;
  margee_total_weight_kg: string;
  margee_cost_per_kg: string;
  notes?: string | null;
  created_by_name?: string;
  created_at?: string;
}

export interface BatchWeightEntry {
  id: number;
  entry_index: number;
  hen_type: HenType;
  before_cutting_weight_kg: string;
  weight_kg?: string;
}

export interface BatchItem {
  id: number;
  hen_type: HenType;
  hen_count: number;
  before_cutting_weight_kg: string;
  after_cutting_weight_kg: string | null;
  selling_rate_per_kg?: string | null;
  purchase?: number | null;
  purchase_cost_per_kg_snapshot?: string | null;
  line_amount?: string | null;
  weight_entries?: BatchWeightEntry[];
}

export interface BatchPhoto {
  id: number;
  photo_stage: PhotoStage;
  hen_type: 'MARGA' | 'MARGEE' | 'COMBINED';
  image: string;
  mime_type: string;
  file_size_bytes: number;
  created_at: string;
}

export interface Batch {
  id: number;
  batch_code: string;
  batch_date: string;
  customer: Customer;
  assigned_user?: number | null;
  assigned_user_name?: string | null;
  status: BatchStatus;
  submitted_at?: string | null;
  notes?: string | null;
  items: BatchItem[];
  photos: BatchPhoto[];
  combined_hen_count?: number;
  combined_before_weight_kg?: string;
  photo_count?: number;
  max_photos?: number;
  estimated_total?: string;
  created_at: string;
}

export interface BatchCounts {
  allocated: number;
  in_progress: number;
  submitted: number;
  completed: number;
}

export interface DashboardSummary {
  date: string;
  batches?: BatchCounts;
  my_batches?: BatchCounts;
  total_billed?: string;
  payments_received?: string;
  total_outstanding?: string;
  failed_whatsapp_count?: number;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
