import { Redirect } from 'expo-router';

// Una dirección que no existe lleva a la aldea.
export default function NoEncontrada() {
  return <Redirect href="/" />;
}
