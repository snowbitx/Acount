import AppKit
import SwiftUI

/// Hosts each section page in its own persistent NSHostingView inside a plain AppKit container.
/// Switching pages only flips `isHidden`, so SwiftUI does not rebuild or re-layout inactive pages.
struct WorkspaceHost: NSViewRepresentable {
    @ObservedObject var state: AppState
    @Binding var activeSheet: MainWorkspaceView.ActiveSheet?

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeNSView(context: Context) -> NSView {
        let container = FlippingContainerView()
        context.coordinator.container = container
        context.coordinator.updatePages(state: state, activeSheet: $activeSheet)
        return container
    }

    func updateNSView(_ nsView: NSView, context: Context) {
        context.coordinator.updatePages(state: state, activeSheet: $activeSheet)
    }

    @MainActor
    final class Coordinator {
        weak var container: NSView?
        private var hosts: [AppSection: NSHostingView<AnyView>] = [:]
        private var activeSection: AppSection = .accounts

        func updatePages(state: AppState, activeSheet: Binding<MainWorkspaceView.ActiveSheet?>) {
            guard let container else { return }
            let target = state.section
            if hosts[target] == nil {
                buildPage(target, state: state, activeSheet: activeSheet, in: container)
            }
            if target != activeSection {
                hosts[activeSection]?.isHidden = true
                hosts[target]?.isHidden = false
                hosts[target]?.needsDisplay = true
                activeSection = target
            }
        }

        private func buildPage(
            _ section: AppSection,
            state: AppState,
            activeSheet: Binding<MainWorkspaceView.ActiveSheet?>,
            in container: NSView
        ) {
            let page: AnyView
            switch section {
            case .accounts:
                page = AnyView(AccountsPage(activeSheet: activeSheet).environmentObject(state))
            case .websites:
                page = AnyView(WebsitesPage(activeSheet: activeSheet).environmentObject(state))
            case .todos:
                page = AnyView(TodosPage(activeSheet: activeSheet).environmentObject(state))
            case .memos:
                page = AnyView(MemosPage(activeSheet: activeSheet).environmentObject(state))
            case .configs:
                page = AnyView(ConfigsPage(activeSheet: activeSheet).environmentObject(state))
            }
            let host = NSHostingView(rootView: page)
            host.translatesAutoresizingMaskIntoConstraints = false
            host.isHidden = section != state.section
            container.addSubview(host)
            NSLayoutConstraint.activate([
                host.topAnchor.constraint(equalTo: container.topAnchor),
                host.leadingAnchor.constraint(equalTo: container.leadingAnchor),
                host.trailingAnchor.constraint(equalTo: container.trailingAnchor),
                host.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            ])
            hosts[section] = host
        }
    }
}

final class FlippingContainerView: NSView {
    override var isFlipped: Bool { true }
}
