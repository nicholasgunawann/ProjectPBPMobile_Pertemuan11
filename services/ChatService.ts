import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import {
  messagesCollection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot
} from '../firebase';

export interface MessageType {
  id: string;
  text?: string;
  user: string;
  userId: string;
  createdAt: Date;
  type: 'text' | 'image';
  imageUri?: string;
  synced?: boolean; // kalau true berarti udah sinkron ke Firestore
}

const MESSAGES_KEY = '@chat_messages';

export class ChatService {
  private static messageListeners: ((messages: MessageType[]) => void)[] = [];
  private static isOnline = true;
  private static firestoreUnsubscribe: (() => void) | null = null;
  private static initialized = false;

  // INIT & LISTENER
  static async initialize() {
    if (this.initialized) return;
    this.initialized = true;

    // Monitor status koneksi
    NetInfo.addEventListener(state => {
      this.isOnline = state.isConnected ?? false;
      console.log('Connection status:', this.isOnline ? 'ONLINE' : 'OFFLINE');
      this.setupMessageListener();
    });

    const netState = await NetInfo.fetch();
    this.isOnline = netState.isConnected ?? false;
    this.setupMessageListener();
  }

  static setupMessageListener() {
    // Bersihkan listener lama
    if (this.firestoreUnsubscribe) {
      this.firestoreUnsubscribe();
      this.firestoreUnsubscribe = null;
    }

    if (this.isOnline) {
      try {
        const q = query(messagesCollection, orderBy('createdAt', 'asc'));
        this.firestoreUnsubscribe = onSnapshot(
          q,
          snapshot => {
            const messages: MessageType[] = [];
            snapshot.forEach(doc => {
              const data: any = doc.data();
              if (!data.createdAt) return; // skip dokumen tanpa timestamp

              messages.push({
                id: doc.id,
                text: data.text,
                user: data.user,
                userId: data.userId,
                createdAt: data.createdAt.toDate(),
                type: data.type || 'text',
                imageUri: data.imageUri,
                synced: true,
              });
            });

            console.log('Firestore snapshot, messages:', messages.length);

            // Simpan ke local storage
            this.saveToLocal(messages);

            // Beri tahu semua subscriber (ChatScreen)
            this.notifyListeners(messages);
          },
          error => {
            console.error('Firestore listener error:', error);
            this.loadFromLocal();
          }
        );
      } catch (error) {
        console.error('Error setting up Firestore listener:', error);
        this.loadFromLocal();
      }
    } else {
      // Offline: hanya pakai data lokal
      this.loadFromLocal();
    }
  }

  // SEND MESSAGE
  static async sendMessage(
    message: Omit<MessageType, 'id' | 'createdAt' | 'synced'>
  ) {
    console.log('ChatService.sendMessage called with:', message);
    console.log('Current online status:', this.isOnline);

    if (!this.isOnline) {
      throw new Error(
        'Tidak bisa kirim pesan dalam mode offline. Hubungkan internet terlebih dahulu.'
      );
    }

    // Ambil pesan lokal dulu
    const localMessages = await this.getLocalMessages();

    // Tambah pesan baru versi lokal 
    const tempMessage: MessageType = {
      id: `local-${Date.now()}`,
      text: message.text,
      user: message.user,
      userId: message.userId,
      createdAt: new Date(),
      type: message.type,
      imageUri: message.imageUri,
      synced: false,
    };

    const updatedLocal = [...localMessages, tempMessage];

    await this.saveToLocal(updatedLocal);
    this.notifyListeners(updatedLocal); 

    // Kirim ke Firestore 
    try {
      const firestoreData: any = {
        text: message.text,
        user: message.user,
        userId: message.userId,
        type: message.type,
        createdAt: serverTimestamp(),
      };

      if (message.imageUri) {
        firestoreData.imageUri = message.imageUri;
      }

      console.log('Sending to Firestore:', firestoreData);
      await addDoc(messagesCollection, firestoreData);
      console.log('Successfully sent to Firestore');
    } catch (error) {
      console.error('ChatService error sending to Firestore:', error);

      // Kalau kirim gagal, hapus pesan lokal yang tadi ditambah
      const rollback = updatedLocal.filter(m => m.id !== tempMessage.id);
      await this.saveToLocal(rollback);
      this.notifyListeners(rollback);

      throw error;
    }
  }

  // SUBSCRIBE & LOCAL STORAGE
  static subscribe(callback: (messages: MessageType[]) => void) {
    this.messageListeners.push(callback);

    // Saat pertama kali subscribe, tampilkan history lokal dulu
    this.loadFromLocal();

    return () => {
      const index = this.messageListeners.indexOf(callback);
      if (index > -1) {
        this.messageListeners.splice(index, 1);
      }
    };
  }

  private static notifyListeners(messages: MessageType[]) {
    console.log('notifyListeners called with messages:', messages.length);
    console.log('Active listeners:', this.messageListeners.length);
    this.messageListeners.forEach(cb => cb(messages));
  }

  private static async saveToLocal(messages: MessageType[]) {
    try {
      await AsyncStorage.setItem(MESSAGES_KEY, JSON.stringify(messages));
    } catch (error) {
      console.error('Error saving to local storage:', error);
    }
  }

  private static async getLocalMessages(): Promise<MessageType[]> {
    try {
      const savedMessages = await AsyncStorage.getItem(MESSAGES_KEY);
      if (savedMessages) {
        return JSON.parse(savedMessages).map((msg: any) => ({
          ...msg,
          createdAt: new Date(msg.createdAt),
        }));
      }
      return [];
    } catch (error) {
      console.error('Error loading from local storage:', error);
      return [];
    }
  }

  private static async loadFromLocal() {
    const messages = await this.getLocalMessages();
    console.log('Loaded from local:', messages.length);
    this.notifyListeners(messages);
  }

  static getConnectionStatus() {
    return this.isOnline;
  }
}
