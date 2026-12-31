import SwiftUI

struct ComfortableFieldStyle: TextFieldStyle {
    var minHeight: CGFloat = 40

    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .textFieldStyle(.plain)
            .font(.body)
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .frame(minHeight: minHeight, alignment: .leading)
            .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(Color.primary.opacity(0.14), lineWidth: 1)
            )
    }
}

extension View {
    func comfortablePlainField() -> some View {
        modifier(ComfortablePlainFieldModifier())
    }

    func comfortableEditorBox(minHeight: CGFloat = 90) -> some View {
        self
            .font(.body)
            .scrollContentBackground(.hidden)
            .padding(.horizontal, 8)
            .padding(.vertical, 8)
            .frame(minHeight: minHeight)
            .background(Color(nsColor: .textBackgroundColor), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .stroke(Color.primary.opacity(0.14), lineWidth: 1)
            )
    }
}

private struct ComfortablePlainFieldModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .textFieldStyle(.plain)
            .font(.body)
            .frame(minHeight: 24, alignment: .leading)
    }
}
