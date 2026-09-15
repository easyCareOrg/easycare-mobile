import { Text, View } from "react-native";

export default function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <Text className="text-3xl font-bold text-blue-600">
        ¡App de Cuidados Lista!
      </Text>
      <Text className="text-slate-500 mt-2">El MVP B2C comienza aquí.</Text>
    </View>
  );
}
