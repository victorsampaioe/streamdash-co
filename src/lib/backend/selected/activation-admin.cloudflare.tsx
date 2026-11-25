import {NativeActivationCatalog} from "@/components/activation-native-catalog";
import {requireNativeAdmin} from "@/lib/backend/native-admin-monitoring";
export const requireAdmin=requireNativeAdmin;
export default function AppActivationAdmin(){return <NativeActivationCatalog admin/>;}
