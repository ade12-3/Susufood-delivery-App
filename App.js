import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { View, Text, Button, StyleSheet } from 'react-native';

const Stack = createStackNavigator();

const HomeScreen = ({ navigation }) => {
  const foodMenu = [
    { id: 1, name: 'Pizza', price: 10 },
    { id: 2, name: 'Burger', price: 8 },
    { id: 3, name: 'Sushi', price: 12 },
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Food Menu</Text>
      {foodMenu.map((food) => (
        <View key={food.id} style={styles.menuItem}>
          <Text>{food.name} - ${food.price}</Text>
          <Button title="Add to Cart" onPress={() => alert('Added to cart')} />
        </View>
      ))}
      <Button
        title="Go to Cart"
        onPress={() => navigation.navigate('Cart')}
      />
    </View>
  );
};

const CartScreen = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.header}>Shopping Cart</Text>
      {/* Cart items would be displayed here */}
      <Text>Your cart is empty.</Text>
    </View>
  );
};

const App = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Home">
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Cart" component={CartScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  header: {
    fontSize: 24,
    marginBottom: 20,
  },
  menuItem: {
    marginVertical: 10,
    padding: 10,
    borderColor: '#ccc',
    borderWidth: 1,
  },
});

export default App;