import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import {
  connectCustomerSocket,
  disconnectCustomerSocket,
} from '../infrastructure/customer-socket';
import type {
  BookingStatusChangedPayload,
  LeadStatusChangedPayload,
} from '../domain/types';
import { showToast } from './toastSlice';

/**
 * Foreground Socket.io subscription to `user:{customerId}` (joined server-side).
 * Updates TanStack Query caches and surfaces toasts (Req 10.1, 16.1).
 */
export function useCustomerRealtime() {
  const status = useAppSelector((state) => state.auth.status);
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const appState = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null | undefined) ?? 'active',
  );

  useEffect(() => {
    if (status !== 'authenticated') {
      disconnectCustomerSocket();
      return;
    }

    const onLeadStatusChanged = (payload: LeadStatusChangedPayload) => {
      void queryClient.invalidateQueries({ queryKey: ['customer', 'leads'] });
      dispatch(
        showToast({
          title: 'Lead updated',
          body: `Lead moved to ${payload.toState.replace(/_/g, ' ').toLowerCase()}`,
        }),
      );
    };

    const onBookingStatusChanged = (payload: BookingStatusChangedPayload) => {
      void queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
      void queryClient.invalidateQueries({
        queryKey: ['customer', 'booking', payload.bookingId],
      });
      dispatch(
        showToast({
          title: 'Booking updated',
          body: `Status is now ${payload.toState.replace(/_/g, ' ').toLowerCase()}`,
        }),
      );
    };

    const connect = () => {
      void connectCustomerSocket({ onLeadStatusChanged, onBookingStatusChanged });
    };

    const disconnect = () => {
      disconnectCustomerSocket();
    };

    connect();

    const subscription = AppState.addEventListener('change', (next) => {
      const wasBackground =
        appState.current === 'background' || appState.current === 'inactive';
      appState.current = next;
      if (next === 'active' && wasBackground) {
        connect();
      }
      if (next === 'background' || next === 'inactive') {
        disconnect();
      }
    });

    return () => {
      subscription.remove();
      disconnect();
    };
  }, [dispatch, queryClient, status]);
}
