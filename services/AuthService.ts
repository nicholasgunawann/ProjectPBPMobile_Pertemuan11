import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../firebase';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User as FirebaseUser,
  onAuthStateChanged,
} from 'firebase/auth';

export interface User {
  id: string;
  username: string;
  email: string;
  createdAt: Date;
}

const CURRENT_USER_KEY = '@current_user';

export class AuthService {
  static async register(username: string, email: string, password: string): Promise<{ success: boolean; message: string; user?: User }> {
    try {
      if (username.length < 3) {
        return { success: false, message: 'Username minimal 3 karakter!' };
      }

      if (password.length < 6) {
        return { success: false, message: 'Password minimal 6 karakter!' };
      }

      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // Update profile dengan username
      await updateProfile(firebaseUser, {
        displayName: username
      });

      const newUser: User = {
        id: firebaseUser.uid,
        username: username,
        email: email,
        createdAt: new Date(),
      };

      await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(newUser));
      
      return { success: true, message: 'Registrasi berhasil!', user: newUser };
    } catch (error: any) {
      let message = 'Gagal melakukan registrasi!';
      if (error.code === 'auth/email-already-in-use') {
        message = 'Email sudah digunakan!';
      } else if (error.code === 'auth/invalid-email') {
        message = 'Email tidak valid!';
      } else if (error.code === 'auth/weak-password') {
        message = 'Password terlalu lemah!';
      }
      return { success: false, message };
    }
  }

  static async login(email: string, password: string): Promise<{ success: boolean; message: string; user?: User }> {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      const user: User = {
        id: firebaseUser.uid,
        username: firebaseUser.displayName || 'User',
        email: firebaseUser.email || email,
        createdAt: new Date(),
      };

      await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
      return { success: true, message: 'Login berhasil!', user };
    } catch (error: any) {
      let message = 'Gagal melakukan login!';
      if (error.code === 'auth/user-not-found') {
        message = 'User tidak ditemukan!';
      } else if (error.code === 'auth/wrong-password') {
        message = 'Password salah!';
      } else if (error.code === 'auth/invalid-email') {
        message = 'Email tidak valid!';
      } else if (error.code === 'auth/network-request-failed') {
        message = 'Gagal terhubung ke server. Periksa koneksi internet Anda.';
      }
      return { success: false, message };
    }
  }

  static async getCurrentUser(): Promise<User | null> {
    try {
      const userData = await AsyncStorage.getItem(CURRENT_USER_KEY);
      if (userData) {
        const user = JSON.parse(userData);
        return {
          ...user,
          createdAt: new Date(user.createdAt)
        };
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  static async logout(): Promise<void> {
    try {
      await signOut(auth);
      await AsyncStorage.removeItem(CURRENT_USER_KEY);
    } catch (error) {
      console.error('Logout error:', error);
    }
  }

  // Listener ke Firebase Auth (dipakai App.tsx untuk auto-login)
  static subscribeAuth(callback: (user: User | null) => void) {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      console.log("Firebase Auth State Changed:", fbUser?.email || "No user");
      
      if (!fbUser) {
        // Kalau Firebase bilang tidak ada user maka dianggap logout
        await AsyncStorage.removeItem(CURRENT_USER_KEY);
        callback(null);
        return;
      }

      // Coba ambil user dari AsyncStorage 
      const stored = await AsyncStorage.getItem(CURRENT_USER_KEY);
      let user: User;

      if (stored) {
        const parsed = JSON.parse(stored);
        user = {
          ...parsed,
          createdAt: new Date(parsed.createdAt),
        };
        console.log("User from AsyncStorage:", user.username);
      } else {
        // Kalau belum ada, buat dari data Firebase
        user = {
          id: fbUser.uid,
          username: fbUser.displayName || 'User',
          email: fbUser.email || '',
          createdAt: new Date(),
        };
        await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
        console.log("🆕 New user created from Firebase:", user.username);
      }

      callback(user);
    });

    return unsubscribe;
  }
}