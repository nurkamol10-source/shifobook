import {
  Activity,
  Baby,
  Bone,
  Brain,
  Droplets,
  Ear,
  Eye,
  FlaskConical,
  Flower2,
  HeartHandshake,
  HeartPulse,
  Pill,
  Scan,
  ScanLine,
  ScanSearch,
  Scissors,
  Smile,
  Sparkles,
  Stethoscope,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  dentist: Stethoscope,
  orthodontist: Smile,
  cardiologist: HeartPulse,
  pediatrician: Baby,
  gynecologist: Flower2,
  therapist: Stethoscope,
  ultrasound: ScanLine,
  mri: Scan,
  ct: ScanSearch,
  laboratory: FlaskConical,
  lor: Ear,
  dermatologist: Sparkles,
  neurologist: Brain,
  ophthalmologist: Eye,
  orthopedist: Bone,
  endocrinologist: Activity,
  urologist: Droplets,
  gastroenterologist: Pill,
  surgeon: Scissors,
  allergist: Wind,
  physiotherapist: Zap,
  psychiatrist: HeartHandshake,
};

export function SpecialtyIcon({
  slug,
  className,
}: {
  slug: string;
  className?: string;
}) {
  const Icon = ICONS[slug] ?? Stethoscope;
  return <Icon className={className} aria-hidden />;
}
