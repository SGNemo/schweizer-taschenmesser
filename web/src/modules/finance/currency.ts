import { createContext, useContext } from 'react';
import { mainCurrency } from '@/core/money';

/** The currency the finance views show (accounts in other currencies are filtered out; nothing is converted). */
export const CurrencyContext = createContext<string>(mainCurrency());
export const useCurrency = (): string => useContext(CurrencyContext);
