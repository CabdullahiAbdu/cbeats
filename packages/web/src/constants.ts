import { Beat, User, Group, RecoveryItem } from './types';

const mockUsers: User[] = [
    { id: 'u1', name: 'Me (Owner)', avatar: 'https://i.pravatar.cc/150?u=1', role: 'admin', keyFingerprint: '...8xK9', status: 'verified', lastActive: 'Now' },
    { id: 'u2', name: 'Prod. Jane', avatar: 'https://i.pravatar.cc/150?u=2', role: 'editor', keyFingerprint: '...4f2Z', status: 'verified', lastActive: '2h ago' },
    { id: 'u3', name: 'BeatMakerX', avatar: 'https://i.pravatar.cc/150?u=3', role: 'user', keyFingerprint: '...9a1B', status: 'unverified', lastActive: '1d ago' },
    { id: 'u4', name: 'Studio Intern', avatar: 'https://i.pravatar.cc/150?u=4', role: 'user', keyFingerprint: '...2p9L', status: 'revoked', lastActive: '1w ago' },
];

export const MOCK_GROUPS: Group[] = [
    {
        id: 'g1',
        name: 'Core Production Team',
        memberCount: 3,
        members: [mockUsers[0], mockUsers[1], mockUsers[2]],
        sharedAssetsCount: 142,
        encryptionLevel: 'Military'
    },
    {
        id: 'g2',
        name: 'Label Executives',
        memberCount: 2,
        members: [mockUsers[0], mockUsers[3]],
        sharedAssetsCount: 12,
        encryptionLevel: 'Standard'
    }
];

export const MOCK_RECOVERY: RecoveryItem[] = [
    { id: 'r1', fileName: 'Project_Omega_v4.flp', deletedDate: '2023-10-24', originalPath: '/Projects/2023/', status: 'recoverable', size: '145 MB', shardsAvailable: 4 },
    { id: 'r2', fileName: 'Vocal_Chops_Dry.wav', deletedDate: '2023-10-22', originalPath: '/Exports/Stems/', status: 'recoverable', size: '24 MB', shardsAvailable: 3 },
    { id: 'r3', fileName: 'Corrupted_Session.logicx', deletedDate: '2023-09-15', originalPath: '/Projects/Logic/', status: 'corrupted', size: '1.2 GB', shardsAvailable: 1 },
];

// Helper to create mock items
const createMockItem = (id: string, title: string, type: 'audio' | 'video' | 'project' | 'bundle' | 'vst', genre: string, imageId: number, extension: string): Beat => ({
    id,
    title,
    producer: 'Consound',
    bpm: Math.floor(Math.random() * 60) + 90,
    genre,
    tags: ['Exclusive', 'Vault'],
    price: 29.99,
    coverImage: `https://picsum.photos/400/400?random=${imageId}`,
    audioSrc: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', // Mock audio
    date: '2023-10-01',
    fileType: type,
    extension: extension,
    fileSize: '45.2 MB',
    encryptedSize: '46.8 MB',
    redundancyHealth: '4/4 Disks',
    md5Hash: 'a1b2c3d4e5f67890',
    encryptionKeyId: 'RSA-4096-EXP',
    ownerKeyFingerprint: '...8xK9',
    envelopeStatus: 'Owner',
    sharedWith: mockUsers.slice(1)
});

export const MOCK_BEATS: Beat[] = [
  createMockItem('1', 'Midnight Trap', 'audio', 'Trap', 10, 'WAV'),
  createMockItem('2', 'Nebula Lo-Fi', 'audio', 'Lo-Fi', 11, 'MP3'),
  createMockItem('3', 'Omnisphere Patch', 'vst', 'Plug', 99, 'VST3'),
  createMockItem('4', 'Soulful R&B', 'audio', 'RnB', 13, 'WAV'),
  createMockItem('5', 'Neon Drive', 'video', 'Synthwave', 14, 'MP4'),
  createMockItem('6', 'Project Alpha', 'project', 'FLP', 15, 'FLP'),
];

// Create sub-files for drum kits
const kickSample = createMockItem('s1', 'Kick_01', 'audio', 'OneShot', 99, 'WAV');
const snareSample = createMockItem('s2', 'Snare_04', 'audio', 'OneShot', 98, 'WAV');
const hatSample = createMockItem('s3', 'HiHat_Closed', 'audio', 'OneShot', 97, 'WAV');

export const MOCK_DRUMKITS: Beat[] = [
    {
        ...createMockItem('d1', 'Trap Essentials Vol. 1', 'bundle', 'WAV', 30, 'ZIP'),
        isBundle: true,
        contents: [kickSample, snareSample, hatSample]
    },
    {
        ...createMockItem('d2', 'LoFi Textures', 'bundle', 'WAV', 31, 'ZIP'),
        isBundle: true,
        contents: [snareSample, hatSample]
    },
    {
        ...createMockItem('d3', 'Drill Percussion', 'bundle', 'WAV', 32, 'ZIP'),
        isBundle: true,
        contents: [kickSample, hatSample]
    },
];

export const GENRES = ['All', 'Trap', 'Lo-Fi', 'Drill', 'RnB', 'Synthwave', 'Pop'];