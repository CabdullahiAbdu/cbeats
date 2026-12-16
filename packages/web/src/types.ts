export interface Beat {
  id: string;
  title: string;
  producer: string;
  bpm: number;
  genre: string;
  tags: string[];
  price: number;
  coverImage: string; // URL or Blob URL
  audioSrc: string; // URL or Blob URL
  date: string;
  fileType: 'audio' | 'video' | 'project' | 'bundle' | 'file' | 'vst';
  extension?: string;
  fileSize?: string;
  encryptedSize?: string;
  duration?: string;
  rawFile?: File; // For downloads
  
  // Vault Specifics
  isBundle?: boolean;
  contents?: Beat[]; // For Drum Kits/Bundles
  redundancyHealth?: string; // e.g. "4/4 Disks"
  md5Hash?: string;
  encryptionKeyId?: string;
  ownerKeyFingerprint?: string; // e.g. "...4f2Z"
  envelopeStatus?: 'Owner' | 'Shared';
  status?: 'active' | 'revoked' | 'corrupted';
  sharedWith?: User[];
  vaultObject?: any; // Raw vault object from Supabase for download/decrypt
}

export interface User {
  id: string;
  name: string;
  avatar: string;
  role: 'admin' | 'user' | 'editor';
  keyFingerprint?: string;
  status: 'verified' | 'unverified' | 'revoked';
  lastActive: string;
}

export interface Group {
    id: string;
    name: string;
    memberCount: number;
    members: User[];
    sharedAssetsCount: number;
    encryptionLevel: 'Standard' | 'High' | 'Military';
}

export interface RecoveryItem {
    id: string;
    fileName: string;
    deletedDate: string;
    originalPath: string;
    status: 'recoverable' | 'corrupted' | 'archived';
    size: string;
    shardsAvailable: number; // e.g. 3 of 4
}

export type ViewState = 'HOME' | 'BEATS' | 'TRACKS' | 'PROJECTS' | 'PLUGINS' | 'DRUMKITS' | 'GROUPS' | 'RECOVERY' | 'SETTINGS' | 'PROFILE';

export interface FilterState {
  search: string;
  bpmMin: number;
  bpmMax: number;
  genre: string;
}