export const CORE_YEARS = ['2nd Year', '3rd Year', '4th Year'] as const;
export type CoreYear = typeof CORE_YEARS[number];

export const CORE_GENDERS = ['Male', 'Female'] as const;
export type CoreGender = typeof CORE_GENDERS[number];

export const CORE_DOMAINS = [
  'Video Editing',
  'General Volunteering',
  'Photography',
  'Content Writing',
  'Graphic Designing'
] as const;
export type CoreDomain = typeof CORE_DOMAINS[number];

export const CORE_PROJECTS = [
  'Bandhutva',
  'Dhara',
  'Nidaan',
  'Riddhi',
  'Sanyukt',
  'Sparsh',
  'Swet',
  'Udaan',
  'Urja'
] as const;
export type CoreProject = typeof CORE_PROJECTS[number];

export const MANDATORY_CSV_COLUMNS = [
  'Email Address',
  'Name',
  'Roll No',
  'Phone No',
  'Year',
  'Gender',
  'Domain',
  'Project',
  'Hostel Name',
  'Hostel Email'
] as const;

export interface CoreVolunteerData {
  name: string;
  roll_no: string;
  email: string;
  phone: string;
  year: CoreYear;
  gender: CoreGender;
  domain: CoreDomain;
  project: CoreProject;
  hostel_name: string;
  hostel_email: string;
}
