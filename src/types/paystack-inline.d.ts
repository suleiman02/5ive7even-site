declare module '@paystack/inline-js' {
  export interface PaystackTransactionResponse {
    id?: string;
    reference: string;
    message?: string;
    redirecturl?: string;
    status?: string;
    trans?: string;
    transaction?: string;
    trxref?: string;
  }

  export interface PaystackResumeCallbacks {
    onSuccess?: (transaction: PaystackTransactionResponse) => void;
    onCancel?: () => void;
    onError?: (error: {message?: string}) => void;
    onLoad?: (response: {id?: number; accessCode?: string}) => void;
  }

  export default class PaystackPop {
    resumeTransaction(
      accessCode: string,
      callbacks?: PaystackResumeCallbacks
    ): void;
  }
}
