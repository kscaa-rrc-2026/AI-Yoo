import { ClientRole, StaffRole, UserType } from '../enums';

export interface AuthUser {
  id: string;
  userType: UserType;
  email: string;
  displayName: string;
  staffRole?: StaffRole;
  clientRole?: ClientRole;
  clientId?: string; // set only for user_type = client; every client query is scoped to this
}
