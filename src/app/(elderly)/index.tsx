import { Redirect } from 'expo-router';
import { ELDERLY_HOME_HREF } from '@/navigation/routes';

/** Avoid a second competing root index; entry is always /(elderly)/medication. */
export default function ElderlyIndexRedirect() {
  return <Redirect href={ELDERLY_HOME_HREF} />;
}
