/// <reference types="vite/client" />

declare module 'virtual:firebase-config' {
  export interface VirtualFirebaseConfig {
    projectId?: string;
    appId?: string;
    apiKey?: string;
    authDomain?: string;
    firestoreDatabaseId?: string;
    storageBucket?: string;
    messagingSenderId?: string;
    measurementId?: string;
  }
  const config: VirtualFirebaseConfig | null;
  export default config;
}
