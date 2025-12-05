import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  Image,
  Dimensions,
} from "react-native";
import { launchImageLibrary, MediaType } from 'react-native-image-picker';
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../App";
import { AuthService, User } from "../services/AuthService";
import { ChatService, MessageType } from "../services/ChatService";
import { auth } from "../firebase";

type Props = NativeStackScreenProps<RootStackParamList, "Chat">;

const { width: screenWidth } = Dimensions.get('window');

export default function ChatScreen({ route, navigation }: Props) {
  const { user } = route.params;
  
  console.log('ChatScreen with user:', user?.username || 'undefined');

  const [message, setMessage] = useState<string>("");
  const [messages, setMessages] = useState<MessageType[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    console.log('Messages state updated, count:', messages.length);
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  useEffect(() => {
    const unsubscribe = ChatService.subscribe((newMessages) => {
      console.log('ChatScreen received messages:', newMessages.length);
      console.log('Setting messages state...');
      setMessages(newMessages);
      console.log('setMessages called');
    });

    ChatService.initialize();

    const checkConnection = setInterval(() => {
      setIsOnline(ChatService.getConnectionStatus());
    }, 1000);

    return () => {
      unsubscribe();
      clearInterval(checkConnection);
    };
  }, []);

  const sendMessage = async () => {
    if (!message.trim()) return;
    
    if (!auth?.currentUser) {
      console.log("Auth not ready, cannot send message");
      Alert.alert('Error', 'User belum login, tidak bisa kirim pesan.');
      return;
    }
    
    console.log("Sending message...", {
      message: message,
      user: user.username,
      authUser: auth.currentUser?.email,
    });
    
    if (!isOnline) {
      Alert.alert('Offline', 'Tidak bisa kirim pesan dalam mode offline. Hubungkan internet terlebih dahulu.');
      return;
    }

    try {
      await ChatService.sendMessage({
        text: message,
        user: user.username, // AuthService user format
        userId: user.id, // AuthService user format
        type: 'text',
      });
      
      console.log("Message sent successfully!");
      setMessage("");
    } catch (error: any) {
      console.log("Send error:", error.code, error.message);
      Alert.alert('Error', error.message || 'Gagal mengirim pesan. Periksa koneksi internet Anda.');
    }
  };

  const uploadImage = () => {
    openImagePicker();
  };

  const openImagePicker = () => {
    const options = {
      mediaType: 'photo' as MediaType,
      quality: 0.7,
      maxWidth: 800,
      maxHeight: 600,
    };

    launchImageLibrary(options, async (response) => {
      if (response.didCancel || response.errorMessage) {
        if (response.errorMessage) {
          Alert.alert("Error", "Tidak dapat mengakses foto. Pastikan camera permission diaktifkan.");
        }
        return;
      }

      if (response.assets && response.assets[0]) {
        const asset = response.assets[0];

        if (!auth.currentUser) {
          Alert.alert("Error", "User belum login, tidak bisa kirim foto.");
          return;
        }

        if (!isOnline) {
          Alert.alert("Offline", "Tidak bisa kirim foto dalam mode offline.");
          return;
        }

        try {
          await ChatService.sendMessage({
            user: user.username,
            userId: user.id,
            type: 'image',
            imageUri: asset.uri,
            text: `Image ${asset.fileName || 'Image'}`,
          });

          Alert.alert("Berhasil", "Foto berhasil dikirim!");
        } catch (err: any) {
          console.log("Send image error:", err);
          Alert.alert("Error", err.message || "Gagal mengirim foto.");
        }
      }
    });
  };



  const logout = () => {
    Alert.alert(
      "Logout",
      "Yakin ingin keluar?",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            try {
              await AuthService.logout();
              console.log("Logout successful");
            } catch (error) {
              console.log("Logout error:", error);
              Alert.alert("Error", "Gagal logout");
            }
          }
        }
      ]
    );
  };

  const renderItem = ({ item }: { item: MessageType }) => {
    console.log('Rendering item:', item.id, item.text?.substring(0, 20));
    const isMyMessage = item.userId === user.id;
    
    return (
      <View
        style={[
          styles.msgBox,
          isMyMessage ? styles.myMsg : styles.otherMsg,
        ]}
      >
        <Text style={styles.sender}>{item.user}</Text>
        
        {item.type === 'image' && item.imageUri ? (
          <View style={styles.imageContainer}>
            <Image source={{ uri: item.imageUri }} style={styles.messageImage} />
            <Text style={styles.imageCaption}>{item.text}</Text>
          </View>
        ) : (
          <Text style={styles.messageText}>{item.text}</Text>
        )}
        
        <Text style={styles.timestamp}>
          {item.createdAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    );
  };

  if (!user) {
    console.log('User is undefined, redirecting to login...');
    return (
      <View style={styles.container}>
        <Text>Loading user...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.welcomeText}>Hi, {user.username}!</Text>
          <View style={styles.statusContainer}>
            <View style={[styles.statusDot, { backgroundColor: isOnline ? '#28a745' : '#dc3545' }]} />
            <Text style={styles.statusText}>
              {isOnline ? 'Online - Sync to Cloud' : 'Offline - Local Storage'}
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={logout} style={styles.logoutButton}>
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>
      
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 10 }}
        showsVerticalScrollIndicator={true}
        indicatorStyle="default"
        onLayout={() => console.log('FlatList onLayout, data length:', messages.length)}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        style={{ flex: 1 }}
      />
      
      <View style={styles.inputRow}>
        <TouchableOpacity onPress={uploadImage} style={styles.uploadButton}>
          <Text style={styles.uploadButtonText}>📸</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          placeholder="Ketik pesan..."
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={500}
        />
        <TouchableOpacity 
          onPress={sendMessage}
          style={[styles.sendButton, !message.trim() && styles.sendButtonDisabled]}
          disabled={!message.trim()}
        >
          <Text style={styles.sendButtonText}>Kirim</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#dee2e6',
  },
  headerLeft: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#007bff',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 11,
    color: '#6c757d',
  },
  messageCount: {
    fontSize: 12,
    color: '#6c757d',
    marginTop: 2,
  },
  logoutButton: {
    backgroundColor: '#dc3545',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  msgBox: {
    padding: 12,
    marginVertical: 6,
    borderRadius: 12,
    maxWidth: screenWidth * 0.8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  myMsg: {
    backgroundColor: "#e9ecef",
    alignSelf: "flex-end",
  },
  otherMsg: {
    backgroundColor: "#e9ecef",
    alignSelf: "flex-start",
  },
  sender: {
    fontWeight: "bold",
    marginBottom: 4,
    fontSize: 12,
    color: '#495057',
  },
  messageText: {
    fontSize: 16,
    color: '#212529',
    lineHeight: 20,
  },
  imageContainer: {
    marginVertical: 4,
  },
  messageImage: {
    width: screenWidth * 0.6,
    height: 200,
    borderRadius: 8,
    resizeMode: 'cover',
  },
  imageCaption: {
    fontSize: 12,
    color: '#6c757d',
    marginTop: 4,
    fontStyle: 'italic',
  },
  timestamp: {
    fontSize: 10,
    color: '#6c757d',
    marginTop: 6,
    textAlign: 'right',
  },
  inputRow: {
    flexDirection: "row",
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#dee2e6",
    alignItems: "flex-end",
    backgroundColor: '#f8f9fa',
  },
  uploadButton: {
    backgroundColor: '#28a745',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  uploadButtonText: {
    fontSize: 18,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    marginRight: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 22,
    borderColor: '#dee2e6',
    backgroundColor: '#fff',
    maxHeight: 100,
    fontSize: 16,
  },
  sendButton: {
    backgroundColor: '#007bff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  sendButtonDisabled: {
    backgroundColor: '#6c757d',
  },
  sendButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
});