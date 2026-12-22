# Añade al proyecto Xcode, SOLO en el runner, el target de pruebas de interfaz `AelyCapturas` y
# un esquema compartido que lo corre. No se commitea el proyecto así: el target de la app no
# cambia y el .ipa (otro job, otra máquina) no puede llevar el recorrido dentro.
# Con otro nombre (`anadir-target.rb AelyGirar`) hace lo mismo con ese .swift.
# Usa la gema xcodeproj, que viene con CocoaPods en la imagen de macOS.
require 'xcodeproj'

nombre = ARGV[0] || 'AelyCapturas'

ios = File.expand_path('..', __dir__)
proyecto = Xcodeproj::Project.open(File.join(ios, 'App', 'App.xcodeproj'))
app = proyecto.targets.find { |t| t.name == 'App' } or abort 'No está el target App'
abort "#{nombre} ya existe: este script es para un checkout limpio" if proyecto.targets.any? { |t| t.name == nombre }

pruebas = proyecto.new_target(:ui_test_bundle, nombre, :ios, '14.0')
grupo = proyecto.main_group.new_group(nombre, '../UITests')
pruebas.add_file_references([grupo.new_reference("#{nombre}.swift")])
pruebas.add_dependency(app)
pruebas.build_configurations.each do |c|
  # Sin nombre de producto el bundle sale como «.xctest» y Xcode lo ve producido dos veces.
  c.build_settings['PRODUCT_NAME'] = '$(TARGET_NAME)'
  c.build_settings['TEST_TARGET_NAME'] = 'App'
  c.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = "com.micartera.app.#{nombre.delete_prefix('Aely').downcase}"
  c.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
  c.build_settings['SWIFT_VERSION'] = '5.0'
  c.build_settings['TARGETED_DEVICE_FAMILY'] = '1,2'
end
proyecto.save

esquema = Xcodeproj::XCScheme.new
esquema.add_build_target(app)
esquema.add_test_target(pruebas)
esquema.set_launch_target(app)
esquema.save_as(proyecto.path, nombre, true)
puts "Target y esquema #{nombre} añadidos a #{proyecto.path}"
