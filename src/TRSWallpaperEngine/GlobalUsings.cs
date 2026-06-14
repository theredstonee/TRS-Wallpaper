// Both WPF and WinForms are enabled (WinForms only for NotifyIcon / Screen / PowerStatus).
// Disambiguate the handful of clashing type names in favour of WPF.
global using Application = System.Windows.Application;
global using MessageBox = System.Windows.MessageBox;
