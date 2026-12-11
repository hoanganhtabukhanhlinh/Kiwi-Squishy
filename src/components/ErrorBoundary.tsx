import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFBF8] p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E7DB] p-6 shadow-sm space-y-4 text-center">
            <h2 className="font-display text-lg font-bold text-[#1A1E17]">
              Có lỗi xảy ra khi kết nối dữ liệu
            </h2>
            <p className="text-xs text-[#555D4E] break-words">
              Vui lòng tải lại trang để đồng bộ lại phiên làm việc.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#2B4B15] hover:bg-[#3F6212] text-white text-xs font-semibold rounded-xl cursor-pointer"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
