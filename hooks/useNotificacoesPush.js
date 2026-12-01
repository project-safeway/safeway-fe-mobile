import { useEffect } from 'react';
import {
  configurarNotificacoesEmPrimeiroPlano,
  registrarDispositivoParaPush,
} from '../services/notificacoes';

/** Configura exibição em primeiro plano e registra o Expo Push Token do usuário autenticado. */
export function useNotificacoesPush() {
  useEffect(() => {
    configurarNotificacoesEmPrimeiroPlano();
    registrarDispositivoParaPush();
  }, []);
}
