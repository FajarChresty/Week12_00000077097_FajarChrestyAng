import { decode } from 'base64-arraybuffer';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';
import * as Location from 'expo-location';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from '../../lib/supabase';

// --- TAMBAHAN MODUL 12 ---
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

// Konfigurasi agar notifikasi muncul saat aplikasi terbuka
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true, // Tambahkan ini sesuai error
    shouldShowList: true,   // Tambahkan ini sesuai error
  }),
});
// -------------------------

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const cameraRef = useRef<any>(null);
  
  // State untuk menyimpan token (Opsional untuk tugas, tapi ada di tutorial)
  const [expoPushToken, setExpoPushToken] = useState('');

  useEffect(() => {
    (async () => {
      // Izin Lokasi
      let { status } = await Location.requestForegroundPermissionsAsync(); 
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Allow location to use this app');
      }

      // --- TAMBAHAN MODUL 12: Registrasi Token ---
      const token = await registerForPushNotificationsAsync();
      if (token) setExpoPushToken(token);
      // --------------------------------------------
    })();
  }, []);

  if (!permission) return <View />;
  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={{ textAlign: 'center' }}>We need your permission to show the camera</Text>
        <TouchableOpacity onPress={requestPermission} style={styles.button}>
            <Text>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const takePicture = async () => {
    if (cameraRef.current) {
      try {
        setUploading(true);
        const photo = await cameraRef.current.takePictureAsync();
        setImage(photo.uri);

        const currentLocation = await Location.getCurrentPositionAsync({});
        setLocation(currentLocation);

        await handleUpload(photo.uri, currentLocation);
      } catch (e) {
        Alert.alert("Error", "Gagal mengambil foto atau lokasi");
      } finally {
        setUploading(false);
      }
    }
  };

  const handleUpload = async (uri: string, loc: Location.LocationObject) => {
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
      const fileName = `photo-${Date.now()}.jpg`;

      const { data: storageData, error: storageError } = await supabase.storage
        .from('photos')
        .upload(fileName, decode(base64), { contentType: 'image/jpeg' });

      if (storageError) throw storageError;

      const { data: urlData } = supabase.storage.from('photos').getPublicUrl(fileName);
      const publicUrl = urlData.publicUrl;

      const { error: dbError } = await supabase.from('photo').insert([
        {
          latitude: loc.coords.latitude.toString(),
          longitude: loc.coords.longitude.toString(),
          image_url: publicUrl,
        },
      ]);

      if (dbError) throw dbError;

      // --- TUGAS MODUL 12: Notifikasi Berhasil ---
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Data Berhasil Masuk! ✅",
          body: `Lat: ${loc.coords.latitude}, Long: ${loc.coords.longitude}`,
        },
        trigger: null,
      });
      // --------------------------------------------

    } catch (error: any) {
      // --- TUGAS MODUL 12: Notifikasi Gagal ---
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Data Gagal Masuk! ❌",
          body: `Terjadi kesalahan saat upload data.`,
        },
        trigger: null,
      });
      // -----------------------------------------
      Alert.alert("Upload Gagal", error.message);
    }
  };

  return (
    <View style={styles.container}>
      <CameraView style={styles.camera} ref={cameraRef}>
        <View style={styles.buttonContainer}>
          <TouchableOpacity style={styles.captureButton} onPress={takePicture} disabled={uploading}>
            <Text style={styles.text}>{uploading ? "Loading" : "Foto"}</Text>
          </TouchableOpacity>
        </View>
      </CameraView>
      
      {image && <Image source={{ uri: image }} style={styles.preview} />}
    </View>
  );
}

// --- FUNGSI HELPER TUTORIAL (Langkah 6 & 11) ---
async function registerForPushNotificationsAsync() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return;

  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) return;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  return token;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  camera: { flex: 1 },
  buttonContainer: {
    flex: 1,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    justifyContent: 'center',
    margin: 64,
  },
  captureButton: {
    alignSelf: 'flex-end',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 50,
  },
  text: { fontSize: 18, fontWeight: 'bold', color: 'black' },
  preview: { width: 100, height: 100, position: 'absolute', bottom: 20, left: 20, borderRadius: 10 },
  button: { marginTop: 20, padding: 10, backgroundColor: 'blue' }
});